# GUI revision validation
Baseline 749aca7. Static analysis and layout previews, not authenticated runtime tests.
- Six original HTML pages preserve all original ID/tag pairs and script tags.
- All backend Python and frontend JavaScript files byte-identical to baseline.
- Python AST parsing and Node syntax checks pass.
- OpenAPI YAML parses, local references resolve and method/path pairs match 51 of 51 Flask source routes across 40 resource paths.
- Chromium static layout previews (scripts removed, local CSS inlined) for home, login, registration, student, company and admin at 1440 and 390 px: all 12 had no document-level horizontal overflow. Admin shell manually revealed; real data and interactions not tested.
- Full OpenAPI semantic validation, authenticated regression, real dynamic-content overflow, production deployment and DB catalog verification still pending.
