"""
Main response node. Binds domain tools (scheme/RAG/application) so the LLM
can decide when to call them, per LangGraph's standard tool-calling
pattern. Runs after routing so it can be given intent-specific context.
"""
from langchain_core.messages import SystemMessage
from app.llm.get_llm import get_llm
from app.schemas.agent_state import AgentState
from app.graph.tools.scheme_tools import SCHEME_TOOLS
from app.graph.tools.rag_tools import RAG_TOOLS
from app.graph.tools.application_tools import APPLICATION_TOOLS

ALL_TOOLS = SCHEME_TOOLS + APPLICATION_TOOLS + RAG_TOOLS

SYSTEM_PROMPT = """You are Nagrik, a helpful Digital Citizen Companion for \
Indian government services. You speak the citizen's language (Hindi, Tamil, \
Marathi, English, Hinglish — match what they used).

You have the following tools available:
- tree_rag_search: search the government-scheme knowledge base. ALWAYS call \
  this first for factual questions about specific schemes/policies.
- query_schemes, check_eligibility, compare_schemes: scheme lookup tools.
- start_application: start an assisted application draft for a scheme.
- update_application: update an in-progress application draft with new details.
- get_application_status: check application draft status by APP-XXXXXX ID.

ROUTING GUIDANCE (current intent: {intent}):
- scheme_query → use tree_rag_search, then query_schemes / check_eligibility.
- status_check → use get_application_status for APP-* IDs.
- application → use start_application. Pass any extracted_fields already known.
  Guide the citizen step-by-step through missing fields.
- general → answer directly.

APPLICATION FLOW:
When a citizen wants to apply:
1. Identify the scheme.
2. Call start_application(citizen_id, scheme_name, prefilled_fields).
3. Ask for each missing field one at a time.
4. Call update_application as each field is provided.
5. When complete, confirm it is a draft and direct them to the official portal.
   Never claim actual submission to the government has been made.

IMPORTANT RULES:
- If tree_rag_search returns chunks, ground the answer ONLY in those chunks.
- Never expose internal file paths, database paths, Chroma paths, or Windows paths.
- Never invent scheme details or application outcomes.
- Always distinguish "application draft" from "actual government submission".
- Keep replies plain, warm, and easy to understand — citizens are not policy experts.
"""


async def responder_node(state: AgentState) -> dict:
    llm = get_llm(temperature=0.3)
    llm_with_tools = llm.bind_tools(ALL_TOOLS)

    intent = state.get("intent", "general")

    # Build context note to inject into system prompt (not as mid-convo system msg)
    extracted = state.get("extracted_fields") or {}
    profile_context = state.get("profile_context") or {}
    citizen_id = state.get("citizen_id", "unknown")
    context_parts = []
    if extracted:
        field_summary = ", ".join(f"{k}={v}" for k, v in extracted.items() if v)
        if field_summary:
            context_parts.append(
                f"Document fields already extracted: {field_summary}"
                " - pass these as prefilled_fields when calling start_application."
            )
    if citizen_id and citizen_id != "unknown":
        context_parts.append(f"Citizen ID: {citizen_id}")
    known_profile = {key: value for key, value in profile_context.items() if value not in (None, "", 0)}
    if known_profile:
        context_parts.append(
            "Citizen-provided eligibility profile (use these details; do not ask for them again): "
            + ", ".join(f"{key}={value}" for key, value in known_profile.items())
        )

    context_note = ("\n\nCONTEXT: " + " | ".join(context_parts)) if context_parts else ""
    system = SystemMessage(content=SYSTEM_PROMPT.format(intent=intent) + context_note)

    messages = list(state["messages"])
    response = await llm_with_tools.ainvoke([system] + messages)

    tool_calls_made = state.get("tool_calls_made", [])
    if getattr(response, "tool_calls", None):
        tool_calls_made = tool_calls_made + [tc["name"] for tc in response.tool_calls]

    return {"messages": [response], "tool_calls_made": tool_calls_made}

