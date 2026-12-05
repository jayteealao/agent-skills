# Adapter: `infra` (Terraform, OpenTofu, Pulumi, Helm, Kubernetes manifests, policy and cost checks)

The registry ([../runtime-adapters.md](../runtime-adapters.md)) selects this adapter. [_protocols.md](_protocols.md) owns the enumeration and perturbation rules; this file gives only the steps of this platform.

Infrastructure code has no screen, and its real run changes shared systems. This adapter is **read-only**: it gathers dry-run evidence (a plan, rendered manifests, policy and cost reports) and never applies, deploys, imports, or changes remote state. An `apply`, and the gate on a destroy or a replace, belong to ship (`ship/_release.md` and Block E of the ship-plan), never to verify or probe. Drift between the code and the live system is a health sweep, not a verify step.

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
- **Destroy and replace** — every resource that the plan destroys or replaces (`"actions"` holds `delete`), by address. Each is listed for ship's gate; verify never decides it.
- **Rendered output** — the schema errors of kubeconform, and the policy violations with their rule ids.
- **Cost delta** — the monthly change per environment, when measured.

## Perturb
- **A missing variable** — drop one required variable: validation should name it, not fail later.
- **The other environments** — plan or render every environment that the touched module serves, not only the default one: a change that is safe in dev can replace a resource in prod.
Watch for `fabricated-value` (a default that hides a missing input) and `branch-gap` (a `count` or `for_each` condition that only one environment reaches).

## Tear down
- Delete the local `.terraform/` and plan files that this run made outside the evidence folder. Nothing remote was created.

## Evidence layout
```
<evidence-dir>/
  <env>.plan.json          # terraform show -json, or the rendered manifests
  <env>.plan.txt           # the human-readable plan summary
  <env>.policy.txt         # conftest, checkov, tfsec or trivy output
  <env>.cost.txt           # infracost diff, or "not measured"
  destroy-replace.txt      # every destroy or replace, by address (empty when none)
```

## Remediation hints
- No plan credentials → "Add a read-only role for plans to the project's docs, or accept static checks (validate, lint, render, policy) as the evidence."
- A plan that destroys or replaces → "Not a verify failure: ship's gate (Block E of the ship-plan) asks the person before any apply."
