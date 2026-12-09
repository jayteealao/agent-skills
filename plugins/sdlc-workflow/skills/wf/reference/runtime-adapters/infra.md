# Adapter: `infra` (Terraform, OpenTofu, Pulumi, Helm, Kubernetes manifests, policy and cost checks)

The registry ([../runtime-adapters.md](../runtime-adapters.md)) selects this adapter. [_protocols.md](_protocols.md) owns the enumeration and perturbation rules; this file gives only the steps of this platform.

Infrastructure code has no screen, and its real run changes shared systems. This adapter is **read-only**: it gathers dry-run evidence (a plan, rendered manifests, policy and cost reports) and never applies, deploys, imports, or changes remote state. An `apply`, and the gate on a destroy or a replace (`## Ship gate` below), belong to ship, never to verify or probe. Drift between the code and the live system is a health sweep, not a verify step.

## Bootstrap
1. **Find the tool** — Terraform or OpenTofu: `*.tf` and `.terraform.lock.hcl`; Pulumi: `Pulumi.yaml`; Helm: `Chart.yaml`; plain Kubernetes: manifests with `apiVersion:` and `kind:`; Kustomize: `kustomization.yaml`.
2. **Initialise without a remote** — Terraform: `terraform init -backend=false -input=false` (OpenTofu: `tofu init …`). Pulumi: `pulumi preview` only with a local or read-only stack that the project names; otherwise skip to the static checks. Helm: `helm dependency build`.
3. **Credentials.** Use only read-only credentials that the project documents for plans. When a plan needs credentials that are not there, do the static checks below and record the wall; never borrow other credentials.

## Enumerate
1. **Recipe rung** — the modules, stacks, charts and overlays that the repo declares, and the environments (`*.tfvars`, `values-*.yaml`, overlays).
2. **Static rung** — the files that the diff touches, and the modules or charts that use them.
3. **Traversal rung** — one dry run per touched environment.

## Drive
- **Terraform / OpenTofu** — `terraform validate`, then `terraform plan -lock=false -input=false -out=<evidence>/plan.bin -var-file=<env>.tfvars` and `terraform show -json <evidence>/plan.bin > <evidence>/plan.json`. With no credentials: `terraform validate` and `tflint` only.
- **Helm** — `helm lint`, then `helm template <release> <chart> -f values-<env>.yaml | kubeconform -strict -summary -ignore-missing-schemas`.
- **Kubernetes / Kustomize** — `kustomize build <overlay> | kubeconform -strict -summary`.
- **Policy** — the checks the project has: `conftest test` over the plan JSON or the rendered manifests, `checkov -d .` or `checkov -f plan.json`, `tfsec` or `trivy config`.
- **Cost** — `infracost diff --path <evidence>/plan.json` when infracost is configured; otherwise record "cost: not measured".

## Observe
- **The plan summary** — the counts to add, change and destroy, per environment.
- **Destroy and replace** — every resource that the plan destroys or replaces (`"actions"` holds `delete`), by address. Each is listed for ship's gate (`## Ship gate`); verify never decides it.
- **Rendered output** — the schema errors of kubeconform, and the policy violations with their rule ids.
- **Cost delta** — the monthly change per environment, when measured.

## Perturb
- **A missing variable** — drop one required variable: validation should name it, not fail later.
- **The other environments** — plan or render every environment that the touched module serves, not only the default one: a change that is safe in dev can replace a resource in prod.
Watch for `fabricated-value` (a default that hides a missing input) and `branch-gap` (a `count` or `for_each` condition that only one environment reaches).

## Tear down
- Delete the local `.terraform/` and plan files that this run made outside the evidence folder. Nothing remote was created.

## Ship gate
Ship runs this gate before any apply (Step 5.0 of [../ship/_release.md](../ship/_release.md)). For each environment that the release applies, run the preview of its stack, save the output as `<env>.preview.txt` in the evidence folder, and match the destroy pattern: write it as the one line of `destroy.pattern` in the evidence folder (an argument loses its quotes and backslashes in some shells), then `rg -n -o -A3 -f destroy.pattern <env>.preview.txt`. Each hit names a resource that the apply destroys or replaces. A stack with no pattern has no machine-readable preview: the gate asks on every apply of it, and the question says why. The gate matches only a machine-readable preview: a text plan words a replace in more ways than one pattern can hold.

- **Terraform / OpenTofu** — preview: `terraform plan -input=false -var-file=<env>.tfvars -out=<env>.tfplan && terraform show -json <env>.tfplan` (`tofu` for both); destroy pattern: `"address":"(?:[^"\\]|\\.)+"(?:[^{}"]|"(?:[^"\\]|\\.)*")*"change":\{"actions":\[[^\]]*"delete"` (the `actions` of a destroy are `["delete"]`, of a replace `["delete","create"]` or `["create","delete"]`, whatever the reason: tainted, requested, or `replace_triggered_by`)
- **Pulumi** — preview: `pulumi preview --json --stack <stack>`; destroy pattern: `"op":\s*"(delete|replace|create-replacement|delete-replaced)"`
- **Helm** — preview: `helm diff upgrade <release> <chart> -f values-<env>.yaml --no-color` (the helm-diff plugin; without it Helm has no pattern); destroy pattern: `has been removed:`
- **Kubernetes / Kustomize** — preview: `kubectl diff -k <overlay>` (or `-f <dir>`); destroy pattern: none, because `kubectl diff` does not list what an apply prunes or replaces

## Evidence layout
```
<evidence-dir>/
  <env>.plan.json          # terraform show -json, or the rendered manifests
  <env>.plan.txt           # the human-readable plan summary
  <env>.policy.txt         # conftest, checkov, tfsec or trivy output
  <env>.cost.txt           # infracost diff, or "not measured"
  <env>.preview.txt        # ship only: the preview that the destroy gate matched
  destroy-replace.txt      # every destroy or replace, by address (empty when none)
```

## Remediation hints
- No plan credentials → "Add a read-only role for plans to the project's docs, or accept static checks (validate, lint, render, policy) as the evidence."
- A plan that destroys or replaces → "Not a verify failure: ship's destroy gate asks the person before any apply."
