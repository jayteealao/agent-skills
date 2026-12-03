# Adapter: `pipeline` (dbt, Airflow, Dagster, data-quality checks)

The registry ([../runtime-adapters.md](../runtime-adapters.md)) selects this adapter. [_protocols.md](_protocols.md) owns the enumeration and perturbation rules; this file gives only the steps of this platform.

A pipeline has no screen. Its surface is the tables it writes and the runs of its jobs. Run it only against a local or scratch target (a dbt `dev` target, a local warehouse such as DuckDB, a test database), never against production.

## Bootstrap
1. **Find the target** — dbt: `profiles.yml` and its `dev` target (`dbt debug`). Airflow: `airflow db migrate` on a local SQLite home (`AIRFLOW_HOME` in the evidence folder). Dagster: `dagster dev` or `dagster job execute` on a local instance.
2. **Load the inputs** — dbt seeds (`dbt seed`), the fixture files of the repo, or a sample that the project documents.
3. **Resolution attempt before failing:** when the target needs a warehouse account, look for a local adapter (`dbt-duckdb`, a docker compose service) before you declare the wall.

## Enumerate
1. **Recipe rung** — dbt: `dbt ls --resource-type model test`. Airflow: `airflow dags list` and the tasks of each DAG. Dagster: the assets and jobs of the code location.
2. **Static rung** — the models, DAG files and asset definitions that the diff touches, and what reads them downstream (`dbt ls --select <model>+`).
3. **Traversal rung** — one full run of the changed part, recording which models or tasks ran.

## Drive
- **dbt** — `dbt build --select <changed>+` runs the models and their tests. Add `--target dev`.
- **Airflow** — `python -c "from airflow.models import DagBag; b = DagBag(); assert not b.import_errors, b.import_errors"` for the DAGs that load, then `airflow dags test <dag_id> <date>` for the changed DAG.
- **Dagster** — `dagster asset materialize --select <asset>` or `dagster job execute -j <job>`.
- **Data-quality checks** — the checks that the project has: dbt tests, Great Expectations or Soda checks, or a short query per acceptance criterion (row count, nulls in a key, unique keys, a sum that must not change).

## Observe
- **Run status** — each model, task or asset: success, failure or skipped, from the run output.
- **Row counts and samples** — query each changed table: the count, and 5 rows.
- **Test results** — each data test with its failing rows (`dbt test --store-failures`).
- **Runtime** — the time of each model or task, when a criterion is about it.

## Perturb
- **Empty input** — a seed or source with zero rows: the run should end with an empty result or a clear test failure, not a crash deep in a model.
- **Late or duplicate data** — a row with an old timestamp, or the same key twice: incremental models and dedup logic should hold.
- **A schema change upstream** — a column renamed in a seed: the error should name the column.
Watch for `fabricated-value` (a default where the data was missing) and `branch-gap` (a check that runs only on the full refresh).

## Tear down
- Drop the scratch schema or delete the local database file that this run made. Stop `dagster dev` or an Airflow process that this run started.

## Evidence layout
```
<evidence-dir>/
  <criterion-or-target-slug>.run.log        # the dbt, airflow or dagster output
  <criterion-or-target-slug>.counts.txt     # the row counts and samples
  <criterion-or-target-slug>.failures.csv   # the failing rows of a data test
```

## Remediation hints
- No local target → "Add a dev target that runs locally (`dbt-duckdb`, a docker compose database), so that the pipeline can run without the warehouse."
- A DAG that does not import → "Run the DagBag check above; the import error names the file and the line."
