"""Create indexes used by the government scheme catalogue."""

from app.rag.neo4j_search import get_driver


INDEXES = (
    "CREATE RANGE INDEX scheme_name_idx IF NOT EXISTS FOR (s:Scheme) ON (s.name)",
    "CREATE RANGE INDEX scheme_level_idx IF NOT EXISTS FOR (s:Scheme) ON (s.level)",
    "CREATE RANGE INDEX beneficiary_category_name_idx IF NOT EXISTS FOR (c:BeneficiaryCategory) ON (c.name)",
    "CREATE FULLTEXT INDEX scheme_name_search_idx IF NOT EXISTS FOR (s:Scheme) ON EACH [s.name, s.summary]",
)


def main() -> None:
    driver = get_driver()
    with driver.session() as session:
        for statement in INDEXES:
            session.run(statement).consume()
    driver.close()
    print("Scheme catalogue indexes are present.")


if __name__ == "__main__":
    main()
