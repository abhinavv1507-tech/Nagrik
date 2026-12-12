"""
app/api/schemes.py
------------------
REST endpoints for the Government Services catalog and recommendations.

Endpoints:
  GET  /api/schemes                   — list / search schemes from Neo4j
  GET  /api/schemes/{scheme_id}       — get a single scheme's full details
  GET  /api/schemes/recommendations   — personalized recommendations
  POST /api/schemes/track-view        — record a citizen viewing a scheme
"""
from __future__ import annotations

import os
import re
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from app.rag.neo4j_search import get_driver

router = APIRouter(prefix="/api/schemes")


# ---------------------------------------------------------------------------
# Helpers – map Neo4j Scheme node to the frontend Scheme shape
# ---------------------------------------------------------------------------

CATEGORY_MAP: dict[str, str] = {
    "agriculture": "Agriculture",
    "education": "Education",
    "health": "Health",
    "housing": "Housing",
    "employment": "Employment",
    "social welfare": "Social Welfare",
    "social": "Social Welfare",
    "women": "Women & Child",
    "child": "Women & Child",
    "pension": "Pension",
    "business": "Business & MSME",
    "msme": "Business & MSME",
    "energy": "Energy",
    "finance": "Business & MSME",
}

BENEFIT_TYPE_MAP: dict[str, str] = {
    "cash transfer": "Cash Transfer",
    "subsidy": "Subsidy",
    "insurance": "Insurance",
    "loan": "Loan",
    "service": "Service",
    "pension": "Pension",
    "scholarship": "Scholarship",
}

IMAGE_COLORS: dict[str, str] = {
    "Agriculture": "bg-green-50",
    "Education": "bg-amber-50",
    "Health": "bg-red-50",
    "Housing": "bg-blue-50",
    "Employment": "bg-violet-50",
    "Social Welfare": "bg-orange-50",
    "Women & Child": "bg-pink-50",
    "Pension": "bg-slate-50",
    "Business & MSME": "bg-indigo-50",
    "Energy": "bg-yellow-50",
}


def _norm_category(raw: str | None) -> str:
    if not raw:
        return "Social Welfare"
    lower = raw.lower().strip()
    for key, val in CATEGORY_MAP.items():
        if key in lower:
            return val
    return "Social Welfare"


def _norm_benefit_type(raw: str | None) -> str:
    if not raw:
        return "Service"
    lower = raw.lower().strip()
    for key, val in BENEFIT_TYPE_MAP.items():
        if key in lower:
            return val
    return "Service"


def _neo4j_row_to_scheme(row: dict) -> dict:
    """Convert a Neo4j Cypher result row to the frontend-compatible Scheme shape."""
    sid = row.get("scheme_id") or row.get("id") or ""
    name = row.get("scheme_name") or row.get("name") or "Unnamed Scheme"
    summary = row.get("summary") or ""
    source_url = row.get("source_url") or ""
    ministry = row.get("ministry") or ""
    department = row.get("department") or ""
    category_raw = row.get("category") or row.get("scheme_category") or ""
    level_raw = (row.get("level") or "Central").strip()
    level = "State" if level_raw.lower() == "state" else "Central"
    category = _norm_category(category_raw)
    benefit_type = _norm_benefit_type(row.get("benefit_type") or "")
    # Deduplicate and clean tags
    tags_raw = row.get("tags") or []
    if isinstance(tags_raw, str):
        tags_raw = [t.strip() for t in tags_raw.split(",") if t.strip()]
    tags = list(dict.fromkeys(tags_raw))[:6]

    rules_raw = row.get("rules") or []
    # Normalise rule dicts – Neo4j may return None-valued fields
    eligibility_rules = []
    for r in rules_raw:
        if not isinstance(r, dict):
            continue
        field = r.get("field") or ""
        if not field:
            continue
        eligibility_rules.append({
            "field": field,
            "label": r.get("label") or field.replace("_", " ").title(),
            "operator": r.get("operator") or "eq",
            "value": r.get("value") or "",
        })

    docs = row.get("documents") or []
    states = row.get("states") or []
    categories_list = row.get("categories") or []

    eligibility_summary = row.get("eligibility_summary") or categories_list[:4] or [
        "Check official portal for eligibility criteria."
    ]
    if isinstance(eligibility_summary, str):
        eligibility_summary = [eligibility_summary]

    return {
        "id": sid,
        "title": name,
        "shortDescription": summary[:160] if summary else f"{name} – government scheme.",
        "description": summary or f"{name} is a government scheme offered by {ministry or department}.",
        "category": category,
        "beneficiaryCategories": categories_list,
        "applicableStates": states,
        "level": level,
        "department": department or ministry,
        "ministry": ministry or department,
        "benefitAmount": row.get("benefit_amount") or None,
        "benefitType": benefit_type,
        "tags": tags if tags else [category.lower()],
        "eligibilityRules": eligibility_rules,
        "eligibilitySummary": eligibility_summary,
        "documentsRequired": docs[:8] if docs else ["Aadhaar Card", "Bank Account Details"],
        "applicationSteps": [
            "Visit the official portal or CSC centre.",
            "Fill in the application form with required details.",
            "Upload supporting documents.",
            "Submit and track application status.",
        ],
        "officialSourceUrl": source_url or "https://india.gov.in",
        "officialSourceName": (source_url.replace("https://", "").replace("http://", "").split("/")[0]
                               if source_url else "india.gov.in"),
        "lastVerified": datetime.utcnow().strftime("%Y-%m-%d"),
        "launchedOn": row.get("launched_on") or "2015-01-01",
        "beneficiariesCount": int(row.get("beneficiaries_count") or 0),
        "rating": float(row.get("rating") or 4.0),
        "processingTimeDays": int(row.get("processing_time_days") or 30),
        "isFeatured": bool(row.get("is_featured") or False),
        "imageColor": IMAGE_COLORS.get(category, "bg-slate-50"),
    }


# ---------------------------------------------------------------------------
# Cypher queries
# ---------------------------------------------------------------------------

LIST_SCHEMES_CYPHER = """
MATCH (s:Scheme)
OPTIONAL MATCH (s)-[:HAS_RULE]->(r:EligibilityRule)
OPTIONAL MATCH (s)-[:REQUIRES]->(d:Document)
OPTIONAL MATCH (s)-[:APPLICABLE_IN]->(st:State)
OPTIONAL MATCH (s)-[:FOR_CATEGORY]->(cat:BeneficiaryCategory)
OPTIONAL MATCH (s)<-[:OFFERS]-(dept:Department)<-[:HAS_DEPARTMENT]-(min:Ministry)
WITH s,
     collect(DISTINCT {field: r.field, operator: r.operator, value: r.value, label: r.label}) AS rules,
     collect(DISTINCT d.type) AS documents,
     collect(DISTINCT st.name) AS states,
     collect(DISTINCT cat.name) AS categories,
     head(collect(DISTINCT dept.name)) AS department,
     head(collect(DISTINCT min.name)) AS ministry
WHERE ($search_query = '' OR toLower(s.name) CONTAINS toLower($search_query) OR toLower(s.summary) CONTAINS toLower($search_query))
  AND ($search_level = 'All' OR toLower(s.level) = toLower($search_level))
RETURN
  s.id AS scheme_id,
  s.name AS scheme_name,
  s.summary AS summary,
  s.source_url AS source_url,
  s.level AS level,
  s.benefit_type AS benefit_type,
  s.benefit_amount AS benefit_amount,
  s.beneficiaries_count AS beneficiaries_count,
  s.rating AS rating,
  s.launched_on AS launched_on,
  s.is_featured AS is_featured,
  s.tags AS tags,
  department,
  ministry,
  categories[0] AS scheme_category,
  rules,
  documents,
  states,
  categories
ORDER BY s.is_featured DESC, s.name ASC
SKIP $skip
LIMIT $limit
"""

GET_SCHEME_CYPHER = """
MATCH (s:Scheme {id: $scheme_id})
OPTIONAL MATCH (s)-[:HAS_RULE]->(r:EligibilityRule)
OPTIONAL MATCH (s)-[:REQUIRES]->(d:Document)
OPTIONAL MATCH (s)-[:APPLICABLE_IN]->(st:State)
OPTIONAL MATCH (s)-[:FOR_CATEGORY]->(cat:BeneficiaryCategory)
OPTIONAL MATCH (s)<-[:OFFERS]-(dept:Department)<-[:HAS_DEPARTMENT]-(min:Ministry)
WITH s,
     collect(DISTINCT {field: r.field, operator: r.operator, value: r.value, label: r.label}) AS rules,
     collect(DISTINCT d.type) AS documents,
     collect(DISTINCT st.name) AS states,
     collect(DISTINCT cat.name) AS categories,
     head(collect(DISTINCT dept.name)) AS department,
     head(collect(DISTINCT min.name)) AS ministry
RETURN
  s.id AS scheme_id,
  s.name AS scheme_name,
  s.summary AS summary,
  s.source_url AS source_url,
  s.level AS level,
  s.benefit_type AS benefit_type,
  s.benefit_amount AS benefit_amount,
  s.beneficiaries_count AS beneficiaries_count,
  s.rating AS rating,
  s.launched_on AS launched_on,
  s.is_featured AS is_featured,
  s.tags AS tags,
  department,
  ministry,
  categories[0] AS scheme_category,
  rules,
  documents,
  states,
  categories
"""

TRACK_VIEW_CYPHER = """
MERGE (c:Citizen {id: $citizen_id})
WITH c
MATCH (s:Scheme {id: $scheme_id})
MERGE (c)-[v:VIEWED]->(s)
ON CREATE SET v.first_viewed = $ts, v.count = 1
ON MATCH  SET v.last_viewed = $ts, v.count = coalesce(v.count, 0) + 1
RETURN s.id AS scheme_id, v.count AS view_count
"""

RECOMMENDATIONS_CYPHER = """
MATCH (s:Scheme)
CALL {
  WITH s
  OPTIONAL MATCH (s)-[:HAS_RULE]->(r:EligibilityRule)
  RETURN collect(DISTINCT {field: r.field, operator: r.operator, value: r.value, label: r.label}) AS rules
}
CALL {
  WITH s
  OPTIONAL MATCH (s)-[:REQUIRES]->(d:Document)
  RETURN collect(DISTINCT d.type) AS documents
}
CALL {
  WITH s
  OPTIONAL MATCH (s)-[:APPLICABLE_IN]->(st:State)
  RETURN collect(DISTINCT st.name) AS states
}
CALL {
  WITH s
  OPTIONAL MATCH (s)-[:FOR_CATEGORY]->(cat:BeneficiaryCategory)
  RETURN collect(DISTINCT cat.name) AS categories
}
CALL {
  WITH s
  OPTIONAL MATCH (s)<-[:OFFERS]-(dept:Department)<-[:HAS_DEPARTMENT]-(min:Ministry)
  RETURN head(collect(DISTINCT dept.name)) AS department, head(collect(DISTINCT min.name)) AS ministry
}
CALL {
  WITH s
  OPTIONAL MATCH (:Citizen {id: $citizen_id})-[:VIEWED]->(seen:Scheme)-[:FOR_CATEGORY]->(:BeneficiaryCategory)<-[:FOR_CATEGORY]-(s)
  RETURN count(DISTINCT seen) AS related_views
}
WITH s, rules, documents, states, categories, department, ministry, related_views,
     [term IN $intent_terms WHERE term <> '' AND (
       toLower(coalesce(s.name, '')) CONTAINS term OR
       toLower(coalesce(s.summary, '')) CONTAINS term OR
       toLower(coalesce(department, '')) CONTAINS term OR
       toLower(coalesce(ministry, '')) CONTAINS term OR
       any(category IN categories WHERE toLower(category) CONTAINS term) OR
       any(state IN states WHERE toLower(state) CONTAINS term) OR
       any(rule IN rules WHERE toLower(coalesce(rule.field, '') + ' ' + coalesce(rule.label, '') + ' ' + coalesce(toString(rule.value), '')) CONTAINS term) OR
       any(document IN documents WHERE toLower(document) CONTAINS term)
     )] AS matched_intent_terms,
     [category IN categories WHERE any(term IN $profile_category_terms WHERE toLower(category) CONTAINS term)] AS matched_profile_categories,
     [state IN states WHERE $profile_state <> '' AND toLower(state) CONTAINS toLower($profile_state)] AS matched_profile_states,
     [rule IN rules WHERE
       (size($profile_category_terms) > 0 AND toLower(coalesce(rule.field, '')) IN ['category', 'caste', 'social_category'] AND any(term IN $profile_category_terms WHERE toLower(toString(coalesce(rule.value, ''))) CONTAINS term)) OR
       ($profile_state <> '' AND toLower(coalesce(rule.field, '')) IN ['state', 'location'] AND toLower(toString(coalesce(rule.value, ''))) CONTAINS toLower($profile_state)) OR
       ($profile_gender <> '' AND toLower(coalesce(rule.field, '')) = 'gender' AND toLower(toString(coalesce(rule.value, ''))) = toLower($profile_gender)) OR
       ($profile_occupation <> '' AND toLower(coalesce(rule.field, '')) IN ['occupation', 'occupation_type'] AND toLower(toString(coalesce(rule.value, ''))) CONTAINS toLower($profile_occupation))
     ] AS matched_profile_rules
WHERE size($intent_terms) = 0 OR size(matched_intent_terms) > 0 OR size(matched_profile_categories) > 0 OR size(matched_profile_states) > 0 OR size(matched_profile_rules) > 0 OR related_views > 0
RETURN
  s.id AS scheme_id,
  s.name AS scheme_name,
  s.summary AS summary,
  s.source_url AS source_url,
  s.level AS level,
  s.benefit_type AS benefit_type,
  s.benefit_amount AS benefit_amount,
  s.beneficiaries_count AS beneficiaries_count,
  s.rating AS rating,
  s.launched_on AS launched_on,
  s.is_featured AS is_featured,
  s.tags AS tags,
  department,
  ministry,
  categories[0] AS scheme_category,
  rules,
  documents,
  states,
  categories,
  matched_intent_terms,
  size(matched_intent_terms) AS intent_hits,
  size(matched_profile_categories) + size(matched_profile_states) + size(matched_profile_rules) AS profile_graph_hits,
  related_views
ORDER BY intent_hits DESC, profile_graph_hits DESC, related_views DESC, s.is_featured DESC
LIMIT $candidate_limit
"""


# ---------------------------------------------------------------------------
# Eligibility scoring (profile-side, runs in Python after fetching schemes)
# ---------------------------------------------------------------------------

def _number(value) -> float | None:
    if isinstance(value, (int, float)):
        return float(value)
    text = str(value or "").casefold()
    multiplier = 10_000_000 if "crore" in text or "crores" in text else 100_000 if "lakh" in text or "lakhs" in text else 1_000 if "thousand" in text else 1
    raw = re.sub(r"[^0-9.\-]", "", text.replace(",", ""))
    try:
        return float(raw) * multiplier if raw else None
    except ValueError:
        return None


def _normalize_social_category(value: str) -> str:
    text = re.sub(r"[^a-z]", "", value.casefold())
    aliases = {
        "sc": ("sc", "scheduledcaste"),
        "st": ("st", "scheduledtribe"),
        "obc": ("obc", "otherbackwardclass", "otherbackwardclasses"),
        "ews": ("ews", "economicallyweakersection", "economicallyweakersections"),
    }
    for canonical, variants in aliases.items():
        if text in variants:
            return canonical
    return text


def _social_category_search_terms(value: str | None) -> list[str]:
    canonical = _normalize_social_category(value or "")
    variants = {
        "sc": ["sc", "scheduled caste"],
        "st": ["st", "scheduled tribe"],
        "obc": ["obc", "other backward class", "other backward classes"],
        "ews": ["ews", "economically weaker section", "economically weaker sections"],
    }
    return variants.get(canonical, [value.casefold()] if value else [])


def _evaluate_profile_rules(scheme_dict: dict, profile: dict) -> dict:
    """Evaluate known rule fields; retain explicit pass/fail/unknown explanations."""
    aliases = {
        "annual_income": "income", "annual_family_income": "income", "family_income": "income",
        "annual_household_income": "income", "household_income": "income", "income_limit": "income",
        "caste": "category", "social_category": "category", "age_in_years": "age", "dob": "age",
        "disability_status": "disability", "occupation_type": "occupation", "family_members": "family_size",
    }
    op_aliases = {
        "=": "eq", "==": "eq", "equals": "eq", "equal": "eq", "is": "eq",
        "<=": "lte", "less_than_or_equal": "lte", "at_most": "lte",
        ">=": "gte", "greater_than_or_equal": "gte", "at_least": "gte",
        "not_equal": "neq", "!=": "neq",
    }
    passed: list[str] = []
    failed: list[str] = []
    unknown: list[str] = []
    for rule in scheme_dict.get("eligibilityRules") or []:
        raw_field = str(rule.get("field") or "").strip().lower().replace(" ", "_").replace("-", "_")
        field = aliases.get(raw_field, raw_field)
        label = str(rule.get("label") or raw_field.replace("_", " ").title())
        op = str(rule.get("operator") or "eq").strip().lower()
        op = op_aliases.get(op, op)
        value = rule.get("value")
        actual = profile.get(field)
        if field == "age":
            try:
                actual = profile.get("age")
                if actual is None and profile.get("dob"):
                    actual = (datetime.utcnow().date() - datetime.strptime(profile["dob"], "%Y-%m-%d").date()).days // 365
            except ValueError:
                actual = None
        if field not in {"income", "age", "gender", "category", "occupation", "state", "disability", "family_size"} or actual in (None, "") or value in (None, ""):
            unknown.append(label)
            continue
        values = value if isinstance(value, list) else [value]
        matched: bool | None
        if field in {"income", "age", "family_size"}:
            actual_number = _number(actual)
            value_numbers = [_number(item) for item in values]
            if actual_number is None or any(item is None for item in value_numbers):
                matched = None
            elif op == "between" and len(value_numbers) == 2:
                matched = value_numbers[0] <= actual_number <= value_numbers[1]
            elif op == "lte":
                matched = actual_number <= value_numbers[0]
            elif op == "gte":
                matched = actual_number >= value_numbers[0]
            elif op in {"eq", "in"}:
                matched = actual_number in value_numbers
            else:
                matched = None
        else:
            actual_text = str(actual).strip().casefold()
            accepted = set()
            for item in values:
                accepted.update(part.strip().casefold() for part in re.split(r"[,/|]", str(item)) if part.strip())
            if field == "category":
                actual_text = _normalize_social_category(actual_text)
                accepted = {_normalize_social_category(item) for item in accepted}
            if field == "disability":
                actual_bool = actual_text in {"true", "yes", "1", "disabled"}
                accepted_bools = {item in {"true", "yes", "1", "disabled"} for item in accepted}
                matched = actual_bool in accepted_bools if op in {"eq", "in"} else actual_bool not in accepted_bools if op == "neq" else None
            elif op in {"eq", "in"}:
                matched = actual_text in accepted
            elif op == "neq":
                matched = actual_text not in accepted
            else:
                matched = None
        if matched is True:
            passed.append(label)
        elif matched is False:
            failed.append(label)
        else:
            unknown.append(label)
    return {"passed": passed, "failed": failed, "unknown": unknown}


def _compute_profile_match(scheme_dict: dict, profile: dict, rule_result: dict | None = None) -> int:
    """Return a conservative profile-fit estimate; unknown rules never count as passes."""
    result = rule_result or _evaluate_profile_rules(scheme_dict, profile)
    passed, failed, unknown = result["passed"], result["failed"], result["unknown"]
    evaluated = len(passed) + len(failed)
    score = round((len(passed) / evaluated) * 65) if evaluated else 10

    category = str(scheme_dict.get("category", "")).casefold()
    text = " ".join(str(scheme_dict.get(key, "")) for key in ("title", "shortDescription", "benefitType", "tags")).casefold()
    occupation = str(profile.get("occupation") or "").casefold()
    affinity = 0
    if any(word in occupation for word in ("student", "school", "college")) and (category == "education" or any(word in text for word in ("scholarship", "student", "education"))):
        affinity += 20
    if any(word in occupation for word in ("farmer", "agricultur")) and (category == "agriculture" or any(word in text for word in ("farmer", "agriculture", "kisan"))):
        affinity += 20
    if str(profile.get("gender") or "").casefold() == "female" and (category == "women & child" or any(word in text for word in ("women", "girl", "maternity"))):
        affinity += 12
    if profile.get("disability") is True and ("disabil" in text or category in {"social welfare", "pension"}):
        affinity += 15
    if str(profile.get("category") or "").casefold() in {"sc", "st", "obc", "ews"} and (category == "education" or "scholarship" in text):
        affinity += 10

    score = min(100, score + affinity)
    if failed:
        score = min(score, 30)
    if unknown:
        score = min(score, 65)
    return score


# ---------------------------------------------------------------------------
# Request / Response models
# ---------------------------------------------------------------------------

class TrackViewRequest(BaseModel):
    citizen_id: str
    scheme_id: str


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.get("")
async def list_schemes(
    query: str = Query(default="", description="Text search on name/summary"),
    category: str = Query(default="All", description="Scheme category filter"),
    level: str = Query(default="All", description="Central | State | All"),
    sort: str = Query(default="relevance", description="relevance|newest|beneficiaries|rating"),
    limit: int = Query(default=18, ge=1, le=18),
    offset: int = Query(default=0, ge=0),
    page: int = Query(default=1, ge=1),
):
    """List government schemes from Neo4j with optional filters."""
    global _driver
    from app.rag.neo4j_search import get_driver, _driver as nd
    driver = get_driver()

    try:
        with driver.session() as sess:
            result = sess.run(
                LIST_SCHEMES_CYPHER,
                search_query=query or "",
                search_level=level if level != "All" else "All",
                skip=(page - 1) * limit + offset,
                limit=limit,
            )
            rows = [dict(r) for r in result]
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Neo4j query failed: {e}")

    schemes = [_neo4j_row_to_scheme(r) for r in rows]

    # Category filter (post-query since Neo4j categories are nodes not a property)
    if category and category != "All":
        schemes = [s for s in schemes if s["category"] == category]

    # Sort
    if sort == "newest":
        schemes.sort(key=lambda s: s.get("launchedOn") or "", reverse=True)
    elif sort == "beneficiaries":
        schemes.sort(key=lambda s: s.get("beneficiariesCount") or 0, reverse=True)
    elif sort == "rating":
        schemes.sort(key=lambda s: s.get("rating") or 0, reverse=True)
    else:
        # Relevance: featured first
        schemes.sort(key=lambda s: (0 if s.get("isFeatured") else 1, s["title"]))

    card_fields = (
        "id", "title", "shortDescription", "category", "level", "department", "ministry",
        "benefitAmount", "benefitType", "rating", "beneficiariesCount", "isFeatured", "imageColor", "launchedOn", "tags",
    )
    card_schemes = [{key: scheme.get(key) for key in card_fields} for scheme in schemes]
    return {"schemes": card_schemes, "total": len(card_schemes), "offset": (page - 1) * limit + offset, "limit": limit, "page": page}


@router.get("/recommendations")
async def get_recommendations(
    citizen_id: str = Query(default="cz-10234"),
    income: Optional[int] = Query(default=None),
    age: Optional[int] = Query(default=None),
    gender: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    dob: Optional[str] = Query(default=None),
    state: Optional[str] = Query(default=None),
    occupation: Optional[str] = Query(default=None),
    disability: Optional[bool] = Query(default=None),
    family_size: Optional[int] = Query(default=None),
    intent: Optional[str] = Query(default=None, max_length=120),
    limit: int = Query(default=6, ge=1, le=20),
):
    """
    Retrieve candidates through scheme, category, state, eligibility, document,
    ministry, and viewed-scheme graph paths; rank them against chat intent and
    the citizen's known profile fields.
    """
    from app.rag.neo4j_search import get_driver
    driver = get_driver()

    profile = {
        "income": income,
        "age": age,
        "gender": gender,
        "category": category,
        "dob": dob,
        "state": state,
        "occupation": occupation,
        "disability": disability,
        "family_size": family_size,
        "intent": intent,
    }

    try:
        with driver.session() as sess:
            stop_words = {"the", "and", "for", "with", "from", "that", "this", "scheme", "schemes", "yojana", "eligible", "eligibility", "benefits", "benefit", "support", "assistance", "find", "need", "want"}
            intent_terms = list(dict.fromkeys(
                word for word in re.findall(r"[\w\u0900-\u097f]+", (intent or "").casefold())
                if len(word) > 2 and word not in stop_words
            ))[:10]
            result = sess.run(
                RECOMMENDATIONS_CYPHER,
                citizen_id=citizen_id,
                intent_terms=intent_terms,
                profile_category_terms=_social_category_search_terms(category),
                profile_state=state or "",
                profile_gender=gender or "",
                profile_occupation=occupation or "",
                candidate_limit=2000,
            )
            rows = [dict(r) for r in result]
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Neo4j recommendations query failed: {e}")

    schemes = []
    for row in rows:
        s = _neo4j_row_to_scheme(row)
        rule_result = _evaluate_profile_rules(s, profile)
        profile_score = _compute_profile_match(s, profile, rule_result)
        # Graph retrieval and graph ranking should agree: reward direct links
        # to this citizen's category, state, and eligibility-rule values.
        category_terms = _social_category_search_terms(category)
        graph_categories = [str(value).casefold() for value in s.get("beneficiaryCategories", [])]
        category_link = bool(category_terms) and any(
            any(term in value for term in category_terms) for value in graph_categories
        )
        state_link = bool(state) and any(
            state.casefold() in str(value).casefold() or str(value).casefold() in state.casefold()
            for value in s.get("applicableStates", [])
        )
        graph_rule_hits = int(row.get("profile_graph_hits") or 0)
        graph_profile_bonus = min(25, (12 if category_link else 0) + (10 if state_link else 0) + min(8, graph_rule_hits * 4))
        profile_score = min(100, profile_score + graph_profile_bonus)
        s["_popularity"] = int(s.get("beneficiariesCount") or 0)
        matched_terms = row.get("matched_intent_terms") or []
        intent_coverage = len(matched_terms) / len(intent_terms) if intent_terms else 0
        intent_score = round(intent_coverage * 45)
        history_bonus = min(10, int(row.get("related_views") or 0) * 5)
        score = min(100, profile_score + intent_score + history_bonus)
        if rule_result["failed"]:
            score = min(score, 30)
        elif rule_result["unknown"]:
            score = min(score, 85)

        reasons = []
        if matched_terms:
            reasons.append(f"Matches your request: {', '.join(matched_terms[:4])}")
        if rule_result["passed"]:
            reasons.append(f"Profile matches listed criteria: {', '.join(rule_result['passed'][:3])}")
        if rule_result["failed"]:
            reasons.append(f"May not meet: {', '.join(rule_result['failed'][:2])}")
        if category_link:
            reasons.append(f"For your beneficiary category: {category}")
        if state_link:
            reasons.append(f"Available in {state}")
        if history_bonus:
            reasons.append("Related to scheme categories you viewed")
        if rule_result["unknown"]:
            reasons.append("Some eligibility details could not be checked from your profile")
        if not reasons:
            reasons.append("Suggested from the available scheme and profile information")

        s["_matchScore"] = score
        s["matchReasons"] = reasons
        schemes.append(s)

    # Relevance and known eligibility drive ranking; popularity only breaks ties.
    schemes.sort(key=lambda s: (-(s["_matchScore"]), 0 if s.get("isFeatured") else 1, -s["_popularity"]))

    # Deduplicate by id
    seen = set()
    deduped = []
    for s in schemes:
        if s["id"] not in seen:
            seen.add(s["id"])
            deduped.append(s)

    top = deduped[:limit]

    clean = []
    for s in top:
        ms = s.pop("_matchScore", 60)
        s.pop("_popularity", None)
        s.pop("beneficiaryCategories", None)
        s.pop("applicableStates", None)
        reasons = s.pop("matchReasons", [])
        s["matchScore"] = ms
        s["matchReasons"] = reasons
        clean.append(s)

    return {"recommendations": clean}



@router.get("/{scheme_id}")
async def get_scheme(scheme_id: str):
    """Get full details for a single scheme."""
    from app.rag.neo4j_search import get_driver
    driver = get_driver()

    try:
        with driver.session() as sess:
            result = sess.run(GET_SCHEME_CYPHER, scheme_id=scheme_id)
            row = result.single()
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Neo4j query failed: {e}")

    if not row:
        raise HTTPException(status_code=404, detail=f"Scheme '{scheme_id}' not found in Neo4j")

    return _neo4j_row_to_scheme(dict(row))


@router.post("/track-view")
async def track_view(body: TrackViewRequest):
    """
    Record that a citizen viewed a scheme.
    Creates/updates a (:Citizen)-[:VIEWED]->(:Scheme) relationship in Neo4j.
    This feeds the view-history cache used for recommendations.
    """
    from app.rag.neo4j_search import get_driver
    driver = get_driver()

    ts = datetime.utcnow().isoformat()
    try:
        with driver.session() as sess:
            result = sess.run(
                TRACK_VIEW_CYPHER,
                citizen_id=body.citizen_id,
                scheme_id=body.scheme_id,
                ts=ts,
            )
            row = result.single()
    except Exception as e:
        # Non-fatal — don't break the UI if tracking fails
        return {"tracked": False, "error": str(e)}

    if not row:
        return {"tracked": False, "error": "Scheme not found in graph"}

    return {"tracked": True, "scheme_id": row["scheme_id"], "view_count": row["view_count"]}
