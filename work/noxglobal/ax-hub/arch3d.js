'use strict';
// AX Hub architecture explorer. Four layers are projected in 3D on a canvas;
// components are HTML buttons placed at their projected positions so they stay
// readable, focusable and translatable. No library: a small yaw/pitch projection.
(() => {
  const root = document.documentElement;
  const box = document.querySelector('[data-arch]');
  if (!box) return;
  const stage = box.querySelector('.arch-stage');
  const canvas = stage.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const panel = box.querySelector('.arch-panel');
  const stepBar = box.querySelector('.arch-step');
  const stepLabel = stepBar.querySelector('span');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const L = o => (root.lang === 'ko' ? o.ko : o.en);

  const layers = [
    {y: 225, tint: '--gray-bg', name: {en: 'Developer side', ko: '사용자 PC'}},
    {y: 75, tint: '--blue-bg', name: {en: 'Control plane', ko: '제어'}},
    {y: -75, tint: '--green-bg', name: {en: 'Build & verify', ko: '검사·빌드·검증'}},
    {y: -225, tint: '--yellow-bg', name: {en: 'Deploy & run', ko: '배포·실행'}},
  ];

  // x/z place a component on its layer plane (plane spans ±260 × ±140).
  const nodes = [
    {id: 'ai', layer: 0, x: 0, z: 0,
      name: {en: 'AI agent', ko: 'AI 에이전트'}, sub: {en: 'Claude Code · Codex', ko: 'Claude Code · Codex'},
      role: {en: 'Analyses the user\'s project, writes the Dockerfile and Compose file, registers the app over MCP and pushes with Git.', ko: '사용자 프로젝트를 분석해 Dockerfile·Compose를 직접 작성하고, MCP로 앱을 등록한 뒤 Git으로 Push합니다.'},
      why: {en: 'Most users are not developers. The agent does the packaging, so nobody needs Docker or a build toolchain on their PC.', ko: '사용자 대부분이 개발자가 아닙니다. 패키징은 에이전트가 하고, 빌드는 서버가 하므로 사용자 PC에 Docker가 필요 없습니다.'},
      without: {en: 'Each employee would have to learn containers before shipping a simple internal tool.', ko: '간단한 업무 도구 하나를 올리려 해도 직원마다 컨테이너를 배워야 합니다.'}},
    {id: 'api', layer: 1, x: -95, z: 10,
      name: {en: 'API · MCP · Git proxy', ko: 'API · MCP · Git 프록시'}, sub: {en: 'Go · Gin', ko: 'Go · Gin'},
      role: {en: 'One entry point for the console, MCP tools and Git. Creates the app\'s source repository and issues a 30-minute, single-project push token.', ko: '콘솔·MCP 도구·Git의 단일 입구. 앱 소스 저장소를 만들고, 프로젝트 하나에만 쓰는 30분짜리 Push 토큰을 발급합니다.'},
      why: {en: 'Users have no Git server accounts and ownership lives in AX Hub. The proxy re-checks the token and current ownership on every push, then forwards with a platform account.', ko: '사용자에게는 Git 서버 계정이 없고 소유권은 AX Hub에만 있습니다. 프록시가 Push마다 토큰과 현재 소유권을 다시 확인한 뒤 플랫폼 계정으로 전달합니다.'},
      without: {en: 'Agents would need Git server credentials, and removing someone from a project would not stop their pushes.', ko: '에이전트에게 Git 서버 자격 증명을 줘야 하고, 프로젝트에서 빠진 사람의 Push도 막을 수 없습니다.'}},
    {id: 'queue', layer: 1, x: 120, z: 75,
      name: {en: 'Platform PostgreSQL', ko: '플랫폼 PostgreSQL'}, sub: {en: 'state · job tables · lease', ko: '상태 · 작업 테이블 · lease'},
      role: {en: 'Holds projects, audit history and four job queues. Workers claim jobs with row locks and a lease (6 min for source checks up to 30 min for builds).', ko: '프로젝트·감사 이력과 작업 큐 4개를 담습니다. 작업자는 행 잠금과 lease(소스 검사 6분 ~ 빌드 30분)로 작업을 가져갑니다.'},
      why: {en: 'A message broker would be one more server to run for no gain at this scale. Leases stop duplicate work and drop late results from a worker that lost its job.', ko: '이 규모에서 메시지 브로커는 운영할 서버만 늘립니다. lease가 중복 처리를 막고, 작업을 잃은 작업자의 늦은 결과를 버립니다.'},
      without: {en: 'A restart loses in-flight work, and two workers can finish the same job.', ko: '재시작하면 진행 중인 작업을 잃고, 두 작업자가 같은 작업을 끝낼 수 있습니다.'},
      cost: {en: 'Queue throughput and availability are tied to the platform database.', ko: '큐 처리량과 가용성이 플랫폼 DB에 묶입니다.'}},
    {id: 'console', layer: 1, x: 165, z: -75,
      name: {en: 'Admin console', ko: '관리자 콘솔'}, sub: {en: 'React · TypeScript', ko: 'React · TypeScript'},
      role: {en: 'Approval, secrets, resources, history and operations. Approval is needed once per app.', ko: '승인·Secret·자원·이력·운영 화면. 승인은 앱마다 한 번만 받습니다.'},
      why: {en: 'Approval decides whether an app may run in the company at all. Per-commit safety is left to automated checks, so fixes never wait on an admin.', ko: '승인은 "이 앱을 사내에서 운영해도 되는가"를 판단합니다. 커밋마다의 안전성은 자동 검사가 맡으므로 수정이 관리자를 기다리지 않습니다.'},
      without: {en: 'Every small fix would queue behind a human review.', ko: '작은 수정 하나하나가 사람의 검토를 기다려야 합니다.'},
      cost: {en: 'After approval, commits deploy without human review if they pass the checks.', ko: '승인 뒤의 커밋은 검사만 통과하면 사람이 보지 않고 배포됩니다.'}},
    {id: 'gitea', layer: 2, x: -205, z: 15,
      name: {en: 'App source repos', ko: '앱 소스 저장소'}, sub: {en: 'Gitea · one per app', ko: 'Gitea · 앱마다 하나'},
      role: {en: 'Private repository per app. A push webhook, plus a one-minute reconcile in case a webhook is lost, starts inspection.', ko: '앱마다 비공개 저장소 하나. Push 웹훅과, 웹훅 유실에 대비한 1분 주기 확인이 검사를 시작합니다.'},
      why: {en: 'Git gives commit-level inspection, builds and rollback, and one repository per app lines permissions and change detection up with projects.', ko: 'Git으로 받으면 커밋 단위로 검사·빌드·롤백할 수 있고, 앱마다 저장소를 두면 권한과 변경 감지가 프로젝트와 1:1로 맞습니다.'},
      without: {en: 'Uploads have no history to inspect, diff or roll back to.', ko: '업로드 방식은 검사·비교·롤백할 이력이 남지 않습니다.'}},
    {id: 'source', layer: 2, x: -85, z: -65,
      name: {en: 'Source Worker', ko: 'Source Worker'}, sub: {en: 'commit inspection', ko: '커밋 검사'},
      role: {en: 'Checks disallowed files, embedded secrets, registered secret values appearing in source, and the Dockerfile/Compose contract.', ko: '금지 파일, 소스에 들어간 비밀값, 등록된 Secret 값의 노출, Dockerfile·Compose 규격을 검사합니다.'},
      why: {en: 'Inspection used to run inside the API and was lost on every restart. Rule violations are rejected for good; only transient failures retry.', ko: '예전에는 API 안에서 돌아 재시작 때마다 검사를 잃었습니다. 규칙 위반은 영구 거절하고, 일시적 오류만 재시도합니다.'},
      without: {en: 'Deploying the API drops checks that were in progress.', ko: 'API를 배포할 때마다 진행 중인 검사가 사라집니다.'}},
    {id: 'build', layer: 2, x: 40, z: -65,
      name: {en: 'Build Worker', ko: 'Build Worker'}, sub: {en: 'BuildKit', ko: 'BuildKit'},
      role: {en: 'Builds the image with BuildKit and pushes it to the registry.', ko: 'BuildKit으로 이미지를 빌드해 Registry에 올립니다.'},
      why: {en: 'An executor that talks only to the API: it never receives database credentials or needs to know the schema.', ko: 'API하고만 통신하는 실행 작업자입니다. 플랫폼 DB 접속 정보나 테이블 구조를 받지 않습니다.'},
      without: {en: 'A build host compromise would expose the platform database.', ko: '빌드 호스트가 뚫리면 플랫폼 DB까지 노출됩니다.'}},
    {id: 'registry', layer: 2, x: 175, z: -45,
      name: {en: 'Registry', ko: 'Registry'}, sub: {en: 'pinned by digest', ko: 'digest 고정'},
      role: {en: 'Stores images. Everything downstream refers to an image by digest, never by tag.', ko: '이미지를 보관합니다. 이후 모든 단계는 태그가 아니라 digest로 이미지를 가리킵니다.'},
      why: {en: 'The deploy declaration pins an exact digest, so what was verified is exactly what runs.', ko: '배포 선언이 정확한 digest를 고정하므로, 검증한 이미지가 그대로 실행됩니다.'},
      without: {en: 'A moved tag could run code that was never verified.', ko: '태그가 바뀌면 검증하지 않은 코드가 실행될 수 있습니다.'}},
    {id: 'validate', layer: 2, x: 110, z: 85,
      name: {en: 'Isolated validation', ko: '격리 검증'}, sub: {en: 'throwaway empty DB', ko: '일회용 빈 DB'},
      role: {en: 'The Agent boots the image and checks HTTP readiness before approval. Apps with a database get a fresh empty database, recreated for every run.', ko: '승인 전에 Agent가 이미지를 실제로 띄워 HTTP 응답을 확인합니다. DB를 쓰는 앱은 검증마다 새로 만드는 빈 DB에 연결합니다.'},
      why: {en: 'Admins never approve an image that has not booted. Validation once ran against the real database, so an unreviewed migration could change production data before anyone approved it.', ko: '관리자가 뜨지도 않은 이미지를 승인하지 않게 합니다. 예전에는 실제 DB로 검증해서, 검토 전 마이그레이션이 운영 데이터를 바꿀 수 있었습니다.'},
      without: {en: 'Approval protects nothing about data: rejecting a version does not undo what it already did.', ko: '승인이 데이터를 전혀 보호하지 못합니다. 버전을 거절해도 이미 한 변경은 되돌아오지 않습니다.'}},
    {id: 'publisher', layer: 3, x: -205, z: -60,
      name: {en: 'GitOps Publisher', ko: 'GitOps Publisher'}, sub: {en: 'write-only to deploy repo', ko: '배포 저장소 쓰기 전용'},
      role: {en: 'Commits the app\'s JSON + Compose declaration pair to the deployment repository in one commit. Status becomes "published", which is not "running".', ko: '앱의 JSON·Compose 선언 쌍을 배포 저장소에 한 커밋으로 씁니다. 상태는 "published"이고, 이는 "실행 중"이 아닙니다.'},
      why: {en: 'The Agent holds the Docker socket. Keeping Git write access in a separate process without the socket keeps those two powers apart.', ko: 'Agent는 Docker 소켓을 가집니다. Git 쓰기 권한을 소켓 없는 별도 프로세스에 두어 두 권한을 분리합니다.'},
      without: {en: 'One compromised process could both rewrite the desired state and run containers.', ko: '프로세스 하나가 뚫리면 실행 목표 변경과 컨테이너 실행을 모두 할 수 있습니다.'},
      cost: {en: 'On a single host the split holds in one direction only: the Agent could read the write token from the host.', ko: '단일 호스트에서는 분리가 한 방향만 유효합니다. Agent가 호스트의 쓰기 토큰 파일을 읽을 수 있습니다.'}},
    {id: 'deployrepo', layer: 3, x: -85, z: -95,
      name: {en: 'Deployment repo', ko: '배포 저장소'}, sub: {en: 'desired state in Git', ko: 'Git의 실행 목표'},
      role: {en: 'Holds every app\'s run declaration. Deletion writes "desired: deleted" instead of removing the file, so stacks and volumes are preserved.', ko: '모든 앱의 실행 선언을 담습니다. 삭제는 파일을 지우지 않고 "desired: deleted"로 바꿔 스택과 볼륨을 보존합니다.'},
      why: {en: 'Apps are managed the same way as the platform itself: desired state and its history live in Git.', ko: '앱도 플랫폼과 같은 방식으로 관리합니다. 실행 목표와 그 이력이 Git에 남습니다.'},
      without: {en: 'App state would live only in a database row with no reviewable history.', ko: '앱 상태가 DB 행에만 있고, 검토할 수 있는 이력이 없습니다.'}},
    {id: 'portainer', layer: 3, x: 45, z: -95,
      name: {en: 'Portainer', ko: 'Portainer'}, sub: {en: 'Git source · 1-min poll', ko: 'Git Source · 1분 확인'},
      role: {en: 'Watches the deployment repository and applies changed Compose stacks. It also deploys the platform stack itself.', ko: '배포 저장소를 보고 바뀐 Compose 스택을 적용합니다. 플랫폼 스택 자체도 Portainer가 배포합니다.'},
      why: {en: 'Instead of writing a GitOps controller: change detection, idempotent apply, applied-commit tracking, async apply and failures, registry auth and an operator UI come with it.', ko: 'GitOps 컨트롤러를 직접 만들지 않기 위해서입니다. 변경 감지, 멱등 적용, 적용 커밋 기록, 비동기 적용과 실패 처리, Registry 인증, 운영 화면을 그대로 씁니다.'},
      without: {en: 'All of that would be custom code to build and maintain.', ko: '그 전부를 직접 만들고 유지해야 합니다.'},
      cost: {en: 'Changes made outside Portainer are not auto-repaired, and rollout lags up to a minute.', ko: 'Portainer 밖에서 바꾼 설정은 자동 복구되지 않고, 반영이 최대 1분 늦습니다.'}},
    {id: 'apps', layer: 3, x: 185, z: -70,
      name: {en: 'App containers', ko: '앱 컨테이너'}, sub: {en: 'per-project network', ko: '프로젝트별 네트워크'},
      role: {en: 'Each app runs in its own Compose stack and internal network, with secrets mounted read-only as files.', ko: '앱마다 별도 Compose 스택과 내부 네트워크에서 실행되고, Secret은 읽기 전용 파일로 연결됩니다.'},
      why: {en: 'Secrets never enter Git: the declaration carries only references, and the Agent writes the files before publication.', ko: 'Secret은 Git에 들어가지 않습니다. 선언에는 참조만 있고, 파일은 발행 전에 Agent가 씁니다.'},
      without: {en: 'Anyone who can read the deployment repository would read every secret, forever, in history.', ko: '배포 저장소를 읽을 수 있는 누구나 모든 Secret을 이력에서 영원히 볼 수 있습니다.'}},
    {id: 'agent', layer: 3, x: -60, z: 75,
      name: {en: 'Deploy Agent', ko: 'Deploy Agent'}, sub: {en: 'prepare · observe · route', ko: '준비 · 관측 · 경로'},
      role: {en: 'Prepares secret files and DB networks and leaves a ready receipt; reconciles every 15 s, checks the applied commit and container labels, runs an HTTP check and reports.', ko: 'Secret 파일과 DB 네트워크를 준비하고 준비 완료 표시를 남깁니다. 15초마다 적용 커밋과 컨테이너 라벨을 확인하고, HTTP 검사 후 결과를 보고합니다.'},
      why: {en: 'Portainer applies whatever is committed. Publication waits for the receipt, because a stack applied before its secret files exist cannot start.', ko: 'Portainer는 커밋된 것을 그대로 적용합니다. Secret 파일이 없을 때 적용되면 컨테이너가 못 뜨므로, 발행은 준비 완료 표시를 기다립니다.'},
      without: {en: 'Success would be judged from a Git commit, not from a container that actually answers.', ko: '실제로 응답하는 컨테이너가 아니라 Git 커밋으로 성공을 판단하게 됩니다.'}},
    {id: 'caddy', layer: 3, x: 105, z: 75,
      name: {en: 'Gateway', ko: 'Gateway'}, sub: {en: 'Caddy', ko: 'Caddy'},
      role: {en: 'Routes each app\'s address and ties access to AX Hub sign-in.', ko: '앱별 주소를 라우팅하고 접근을 AX Hub 로그인과 연결합니다.'},
      why: {en: 'A route is wired only after the new version passes its HTTP check, so users never land on a release that failed to start.', ko: '새 버전이 HTTP 검사를 통과한 뒤에만 경로를 연결하므로, 사용자가 기동에 실패한 버전으로 가지 않습니다.'},
      without: {en: 'Traffic could switch to a version that is still crashing.', ko: '아직 죽고 있는 버전으로 트래픽이 넘어갈 수 있습니다.'}},
    {id: 'appdb', layer: 3, x: 220, z: 60,
      name: {en: 'App PostgreSQL', ko: '앱 PostgreSQL'}, sub: {en: 'separate cluster', ko: '별도 클러스터'},
      role: {en: 'Per-app database and role, in a cluster separate from the platform database.', ko: '앱마다 전용 DB와 역할. 플랫폼 DB와 다른 클러스터에 있습니다.'},
      why: {en: 'Login rules and least-privilege roles came first; moving app databases to their own cluster means app networks cannot reach the process holding accounts, sessions and secrets at all.', ko: '접속 규칙과 최소 권한 계정에 더해, 앱 DB를 별도 클러스터로 옮겨 앱 네트워크에서 계정·세션·Secret이 있는 프로세스에 아예 닿지 않게 했습니다.'},
      without: {en: 'One auth bypass or misconfigured rule would expose platform data to every app.', ko: '인증 우회 취약점이나 설정 실수 하나로 플랫폼 데이터가 모든 앱에 노출됩니다.'},
      cost: {en: 'Both clusters still share one host\'s CPU, memory and disk.', ko: '두 클러스터는 여전히 한 호스트의 CPU·메모리·디스크를 함께 씁니다.'}},
  ];
  const byId = Object.fromEntries(nodes.map(n => [n.id, n]));

  const edges = [
    ['ai', 'api'], ['api', 'gitea'], ['gitea', 'source'], ['api', 'queue'], ['source', 'build'],
    ['build', 'registry'], ['registry', 'validate'], ['validate', 'console'], ['api', 'agent'],
    ['agent', 'publisher'], ['publisher', 'deployrepo'], ['deployrepo', 'portainer'], ['portainer', 'apps'],
    ['agent', 'caddy'], ['caddy', 'apps'], ['apps', 'appdb'],
  ];
  const key = (a, b) => a + '>' + b;

  const steps = [
    {on: ['ai', 'api'], go: [['ai', 'api']],
      t: {en: 'The agent writes the Dockerfile and Compose file, then registers the app and asks for repository access over MCP. Code never travels over MCP.', ko: '에이전트가 Dockerfile·Compose를 작성하고, MCP로 앱 등록과 저장소 권한을 요청합니다. 코드는 MCP로 보내지 않습니다.'}},
    {on: ['api', 'gitea'], go: [['api', 'gitea']],
      t: {en: 'The API creates a private repository with a push webhook and returns a 30-minute token valid for this project only.', ko: 'API가 Push 웹훅이 걸린 비공개 저장소를 만들고, 이 프로젝트에만 쓰는 30분짜리 토큰을 돌려줍니다.'}},
    {on: ['ai', 'api', 'gitea'], go: [['ai', 'api'], ['api', 'gitea']],
      t: {en: 'git push goes to the API\'s Git proxy. Ownership is re-checked per request and the push is forwarded with a platform account. The agent never sees Git server credentials.', ko: 'git push는 API의 Git 프록시로 갑니다. 요청마다 소유권을 다시 확인하고 플랫폼 계정으로 전달합니다. 에이전트는 Git 서버 자격 증명을 보지 못합니다.'}},
    {on: ['gitea', 'source', 'queue', 'api'], go: [['gitea', 'source'], ['api', 'queue']],
      t: {en: 'The webhook (or the one-minute reconcile) queues a source job. The Source Worker claims it with a lease and inspects the commit.', ko: '웹훅(또는 1분 주기 확인)이 소스 작업을 큐에 넣습니다. Source Worker가 lease로 가져가 커밋을 검사합니다.'}},
    {on: ['build', 'registry'], go: [['source', 'build'], ['build', 'registry']],
      t: {en: 'The Build Worker builds with BuildKit and pushes. From here on the image is referenced by digest.', ko: 'Build Worker가 BuildKit으로 빌드해 올립니다. 이후로는 digest로 이미지를 가리킵니다.'}},
    {on: ['registry', 'validate'], go: [['registry', 'validate']],
      t: {en: 'Before approval, the Agent boots the image against a fresh empty database and waits for HTTP readiness.', ko: '승인 전에 Agent가 새로 만든 빈 DB로 이미지를 띄워 HTTP 응답을 기다립니다.'}},
    {on: ['validate', 'console'], go: [['validate', 'console']],
      t: {en: 'An admin approves once, and only a build that booted. Later pushes deploy on their own if every check passes, required secrets are connected, the memory budget holds and the commit is still the latest.', ko: '관리자는 한 번만, 그것도 실제로 뜬 빌드만 승인합니다. 이후 Push는 모든 검사 통과, 필수 Secret 연결, 메모리 예산, 최신 커밋 조건을 만족하면 자동 배포됩니다.'}},
    {on: ['api', 'agent', 'publisher'], go: [['api', 'agent'], ['agent', 'publisher']],
      t: {en: 'The Agent writes secret files and DB networks, then leaves a ready receipt. The Publisher waits for it.', ko: 'Agent가 Secret 파일과 DB 네트워크를 만들고 준비 완료 표시를 남깁니다. Publisher는 이 표시를 기다립니다.'}},
    {on: ['publisher', 'deployrepo', 'portainer', 'apps'], go: [['publisher', 'deployrepo'], ['deployrepo', 'portainer'], ['portainer', 'apps']],
      t: {en: 'The Publisher commits the declaration pair: status "published", not "running". Portainer polls within a minute and applies the stack.', ko: 'Publisher가 선언 쌍을 커밋합니다. 상태는 "published"이지 "실행 중"이 아닙니다. Portainer가 1분 안에 감지해 스택을 적용합니다.'}},
    {on: ['agent', 'caddy', 'apps', 'appdb'], go: [['agent', 'caddy'], ['caddy', 'apps'], ['apps', 'appdb']],
      t: {en: 'The Agent confirms the applied commit and container labels, runs an HTTP check and only then wires the route. Status comes from the latest observation; after 3 minutes without one it shows "stale".', ko: 'Agent가 적용 커밋과 컨테이너 라벨을 확인하고 HTTP 검사를 통과한 뒤에야 경로를 연결합니다. 상태는 최근 관측으로만 판단하고, 3분간 관측이 없으면 "stale"로 표시합니다.'}},
  ];

  const intro = {
    kicker: {en: 'Explore', ko: '살펴보기'},
    title: {en: 'Why each part exists', ko: '각 구성요소가 있는 이유'},
    body: {en: 'Drag to rotate. Select a component to see what it does, why it is there and what would break without it. Or play the deploy flow.', ko: '드래그해서 돌려 보세요. 구성요소를 누르면 하는 일, 있는 이유, 없으면 깨지는 것을 보여 줍니다. 배포 흐름을 단계별로 재생할 수도 있습니다.'},
  };

  // ----- DOM nodes -----
  const els = new Map();
  for (const n of nodes) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'arch-node';
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', e => { e.stopPropagation(); select(n.id); });
    stage.appendChild(b);
    els.set(n.id, b);
  }
  function labelNodes() {
    for (const n of nodes) {
      const b = els.get(n.id);
      b.innerHTML = '';
      b.append(L(n.name));
      const s = document.createElement('small'); s.textContent = L(n.sub); b.append(s);
    }
    stage.setAttribute('aria-label', root.lang === 'ko' ? 'AX Hub 3D 구조도. 방향키로 회전' : 'AX Hub 3D architecture. Arrow keys rotate');
  }

  // ----- state -----
  let mode = 'explore', selected = null, step = 0;
  const YAW = -0.28, PITCH = 0.56;
  let yaw = YAW, pitch = PITCH, swayFrom = YAW, lastInteract = 0, visible = true;
  const active = new Set(), lit = new Set();

  function esc(s) { return s.replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c])); }
  function row(dt, dd, cls) { return dd ? `<div><dt>${esc(dt)}</dt><dd${cls ? ` class="${cls}"` : ''}>${esc(dd)}</dd></div>` : ''; }
  function renderPanel() {
    const ko = root.lang === 'ko';
    if (mode === 'flow') {
      const s = steps[step];
      panel.querySelector('.arch-copy').innerHTML =
        `<p class="kicker">${ko ? '배포 흐름' : 'Deploy flow'} · ${step + 1} / ${steps.length}</p>` +
        `<h3>${esc(s.on.map(id => L(byId[id].name)).join(' → '))}</h3><dl>${row(ko ? '무슨 일이 일어나나' : 'What happens', L(s.t))}</dl>`;
      stepLabel.textContent = `${step + 1} / ${steps.length}`;
      return;
    }
    if (!selected) {
      panel.querySelector('.arch-copy').innerHTML = `<p class="kicker">${esc(L(intro.kicker))}</p><h3>${esc(L(intro.title))}</h3><dl><div><dd>${esc(L(intro.body))}</dd></div></dl>`;
      return;
    }
    const n = byId[selected];
    panel.querySelector('.arch-copy').innerHTML =
      `<p class="kicker">${esc(L(layers[n.layer].name))}</p><h3>${esc(L(n.name))}</h3><dl>` +
      row(ko ? '하는 일' : 'What it does', L(n.role)) +
      row(ko ? '왜 있나' : 'Why it is there', L(n.why)) +
      row(ko ? '없으면' : 'Without it', L(n.without)) +
      row(ko ? '감수한 것' : 'Trade-off', n.cost && L(n.cost), 'warn') + '</dl>';
  }

  function applyHighlight() {
    active.clear(); lit.clear();
    if (mode === 'flow') {
      steps[step].on.forEach(id => lit.add(id));
      steps[step].go.forEach(([a, b]) => active.add(key(a, b)));
    } else if (selected) {
      lit.add(selected);
      for (const [a, b] of edges) if (a === selected || b === selected) { active.add(key(a, b)); lit.add(a); lit.add(b); }
    }
    for (const n of nodes) {
      const b = els.get(n.id);
      b.classList.toggle('is-on', mode === 'flow' && lit.has(n.id));
      b.classList.toggle('is-dim', lit.size > 0 && !lit.has(n.id));
      b.setAttribute('aria-pressed', String(mode === 'explore' && selected === n.id));
    }
    draw();
  }

  function select(id) {
    if (mode === 'flow') setMode('explore');
    selected = selected === id ? null : id;
    lastInteract = performance.now();
    applyHighlight(); renderPanel();
  }
  function setMode(m) {
    mode = m;
    box.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
    stepBar.hidden = m !== 'flow';
    if (m === 'flow') { selected = null; step = 0; }
    applyHighlight(); renderPanel();
  }
  box.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
  stepBar.querySelector('[data-step="prev"]').addEventListener('click', () => { step = (step + steps.length - 1) % steps.length; applyHighlight(); renderPanel(); });
  stepBar.querySelector('[data-step="next"]').addEventListener('click', () => { step = (step + 1) % steps.length; applyHighlight(); renderPanel(); });
  box.querySelector('[data-reset]').addEventListener('click', () => { yaw = swayFrom = YAW; pitch = PITCH; selected = null; setMode('explore'); });
  stage.addEventListener('click', () => { if (mode === 'explore' && selected) { selected = null; applyHighlight(); renderPanel(); } });

  // ----- projection -----
  let W = 0, H = 0, scale = 1, dpr = 1;
  const D = 2000;
  function project(x, y, z) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const x1 = x * cy - z * sy, z1 = x * sy + z * cy;
    const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
    const f = D / (D + z2);
    return {x: W / 2 + x1 * f * scale, y: H / 2 - y2 * f * scale + 10, f, depth: z2};
  }
  // Scale so the whole stack fits the stage at the current angle.
  const PX = 270, PZ = 140;
  function fit() {
    scale = 1;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const l of layers) for (const [x, z] of [[-PX, -PZ], [PX, -PZ], [PX, PZ], [-PX, PZ]]) {
      const p = project(x, l.y, z);
      x0 = Math.min(x0, p.x - W / 2); x1 = Math.max(x1, p.x - W / 2);
      y0 = Math.min(y0, p.y - H / 2); y1 = Math.max(y1, p.y - H / 2);
    }
    scale = Math.min((W - 40) / (2 * Math.max(-x0, x1)), (H - 40) / (2 * Math.max(-y0, y1)));
  }
  function nodePos(n) { return project(n.x, layers[n.layer].y, n.z); }
  function resize() {
    const r = stage.getBoundingClientRect();
    W = r.width; H = r.height; dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    fit();
    draw();
  }

  function css(name) { return getComputedStyle(root).getPropertyValue(name).trim() || '#888'; }
  let dash = 0;
  function draw() {
    if (!W) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const line = css('--line-2'), muted = css('--muted'), blue = css('--blue');
    // planes, back to front
    const planes = layers.map((l, i) => {
      const c = [[-PX, -PZ], [PX, -PZ], [PX, PZ], [-PX, PZ]].map(([x, z]) => project(x, l.y, z));
      return {l, i, c, depth: c.reduce((s, p) => s + p.depth, 0) / 4};
    }).sort((a, b) => b.depth - a.depth);
    for (const p of planes) {
      ctx.beginPath(); p.c.forEach((q, k) => (k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath();
      ctx.globalAlpha = 0.72; ctx.fillStyle = css(p.l.tint); ctx.fill();
      ctx.globalAlpha = 1; ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.stroke();
      const a = p.c[0];
      ctx.fillStyle = muted; ctx.font = '11px ' + css('--mono'); ctx.textBaseline = 'bottom';
      ctx.fillText(L(p.l.name).toUpperCase(), a.x + 6, a.y - 4);
    }
    // edges
    for (const [a, b] of edges) {
      const p = nodePos(byId[a]), q = nodePos(byId[b]), on = active.has(key(a, b));
      if (lit.size && !on) ctx.globalAlpha = 0.18;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
      ctx.setLineDash(on ? [] : [4, 5]);
      ctx.strokeStyle = on ? blue : muted; ctx.lineWidth = on ? 2 : 1; ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
      if (on && !reduced) {
        const t = (dash % 100) / 100;
        ctx.beginPath(); ctx.arc(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = blue; ctx.fill();
      }
    }
    // nodes on top, nearer ones above farther ones
    for (const n of nodes) {
      const p = nodePos(n), b = els.get(n.id);
      const s = Math.max(0.72, Math.min(1.08, p.f * Math.min(1, W / 640)));
      b.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%) scale(${s.toFixed(3)})`;
      b.style.zIndex = String(1000 - Math.round(p.depth));
    }
  }

  // ----- interaction -----
  let drag = null;
  stage.addEventListener('pointerdown', e => {
    if (e.target.closest('.arch-node')) return;
    drag = {x: e.clientX, y: e.clientY, yaw, pitch, moved: false};
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    yaw = swayFrom = drag.yaw + dx * 0.008;
    pitch = Math.max(0.12, Math.min(1.15, drag.pitch + dy * 0.006));
    lastInteract = performance.now(); draw();
  });
  // A drag must not count as a click that clears the selection.
  let swallowClick = false;
  stage.addEventListener('pointerup', () => { swallowClick = !!(drag && drag.moved); drag = null; });
  stage.addEventListener('pointercancel', () => { drag = null; });
  stage.addEventListener('click', e => { if (swallowClick) { swallowClick = false; e.stopImmediatePropagation(); } }, true);
  stage.addEventListener('keydown', e => {
    const m = {ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, -0.08], ArrowDown: [0, 0.08]}[e.key];
    if (!m || e.target !== stage) return;
    e.preventDefault(); yaw = swayFrom = yaw + m[0]; pitch = Math.max(0.12, Math.min(1.15, pitch + m[1]));
    lastInteract = performance.now(); draw();
  });

  // ----- loop -----
  function frame(now) {
    if (visible && !document.hidden) {
      let changed = false;
      // A slow sway around the angle the visitor left it at, never a full spin, so labels stay readable.
      if (!reduced && !drag && !selected && now - lastInteract > 4000) { yaw = swayFrom + 0.1 * Math.sin((now - lastInteract - 4000) / 2600); changed = true; }
      if (!reduced && active.size) { dash += 0.9; changed = true; }
      if (changed) draw();
    }
    requestAnimationFrame(frame);
  }
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(stage);
  new ResizeObserver(resize).observe(stage);
  new MutationObserver(draw).observe(root, {attributes: true, attributeFilter: ['data-theme', 'data-princess']});
  addEventListener('langchange', () => { labelNodes(); renderPanel(); draw(); });

  lastInteract = performance.now();
  labelNodes(); setMode('explore'); resize();
  requestAnimationFrame(frame);
})();
