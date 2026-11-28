# 0007. Authentic Platform Pipeline, Working Tree Deploy Loop, and Live Construction

Status: accepted

## Context
Even after introducing Era 0 Ground Zero (ADR-0005) and a pure Terminal Popup (ADR-0006), the simulation still skipped critical real-world engineering links:
- `git commit` succeeded without staging (`git add`), and remote repositories were absent.
- Docker skipped starting the Docker Engine, used synthetic key-value fields instead of `Dockerfile` instructions, never ran or health-checked the container locally, and bypassed pushing to a **Container Registry**.
- Kubernetes skipped `kubeconfig` authentication, skipped installing a CNI network plugin (`NotReady` → `Ready`), skipped `nvidia-smi` and the NVIDIA Device Plugin, and skipped deploying a real Model Server and Kubernetes `Service`.
- In Eras 1–5, editing a file mutated the **Live Cluster** instantaneously instead of separating the local **Working Tree** from build/push/apply/GitOps rollout.
- Hardware on the Floor jumped instantaneously from dashed chalk to finished machinery on the last step.

## Decision
1. **Expand Era 0 to 26 Authentic Steps Across the 5 Foundations**:
   Keep the 5 spatial **Foundations** on the Floor while deepening each to 4–6 real-world steps covering remote repo creation, `git add`/`commit`/`push`, Docker Engine start, `Dockerfile` authoring, `docker build`/`run`/`curl /health`/`push`, `kubeadm init`, `~/.kube/config`, CNI `NotReady` → `Ready`, `nvidia-smi`, NVIDIA Device Plugin, `vLLM` + PVC, Proxy + `Service`, `kubectl logs`, Gateway `HTTPRoute`, `curl -N`, and `/metrics`, with authentic failures when steps are skipped.
2. **Separate Working Tree from Live Cluster in Eras 1–5**:
   `set`, `echo >>`, and beginner Guided Fixes modify `workingFiles` (the **Working Tree**) rather than mutating `files` (the **Live Cluster**) immediately. Deploying requires `docker build` + `docker push` when `apps/proxy/Dockerfile` is dirty (otherwise `kubectl apply` fails with `ImagePullBackOff`), and `kubectl apply -f ...` or `git add .` → `git commit` → `git push` (with Argo CD auto-sync when enabled).
3. **Progressive Floor Construction, Streamed Logs, and Embedded Live Tool Apps**:
   Render each Foundation's hardware piece-by-piece on the Floor and inside a live `#s0-build-preview` canvas as steps complete, stream multi-line build logs (~2.0–2.5s), and embed a **Live Tool App** bar above the terminal supporting real GUI initialization actions (`Create New Repo`, `Start Docker Engine`) alongside CLI commands.

## Considered Options
- Keep the 15-step Era 0 and instant-apply `set` edits from ADR-0005 / ADR-0006
- Deepen Era 0 only while keeping instant-apply in Eras 1–5
- Implement the full Working Tree → Build/Push → Apply/GitOps pipeline across Era 0 and Eras 1–5 with progressive construction and Live Tool Apps

## Consequences
- Supersedes the 3-step-per-Foundation limit in ADR-0005 and the instant-apply assumption in ADR-0006.
- Every Foundation step and Era 1–5 configuration edit teaches the real-world operational loop without bringing back `<textarea>` forms.
