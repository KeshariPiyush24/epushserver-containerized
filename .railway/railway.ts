// Railway project definition. Docker Compose users (EC2/VPS) can ignore this folder.
// Preview: `railway config plan`   Apply: `railway config apply` (see README, "Deploy on Railway").
// Mirrors the published Railway template (service names, variables, networking).
import { defineRailway, github, project, service, volume } from "railway/iac";

// Set to the GitHub repo that contains this project.
const REPO = "KeshariPiyush24/epushserver-containerized";

// Every variable has a description: Railway shows it next to the input when someone deploys the template.
// Cross-service values use the "${{service.VAR}}" string form because a typed db.env.X reference cannot carry a description.
// Not declared on purpose, the images default them: PGDATA (db/railway-entrypoint.sh), DATA_DIR (docker/entrypoint.sh),
// DB_PORT (Dockerfile). The public HTTPS domain is generated per project: `railway domain --service epushserver`.
export default defineRailway(() => {
  const db = service("epush-db", {
    source: github(REPO, { rootDirectory: "/db" }),       // builds db/Dockerfile (schema baked in)
    build: { builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    deploy: { restartPolicyType: "ALWAYS" },
    env: {
      POSTGRES_PASSWORD: {
        value: "${{secret(32)}}",                          // Railway generates a random value once
        description: "Password of the internal PostgreSQL superuser. Generated automatically. The superuser is refused from the network, so it is only usable inside the container; leave it as is.",
      },
      POSTGRES_DB: {
        value: "epushserver",
        description: "Name of the PostgreSQL database created on first start and used by the ePush app. Leave the default unless you need another name.",
      },
      POSTGRES_USER: {
        value: "postgres",
        description: "Internal PostgreSQL superuser. It is refused from the network; the app and database tools use PGUSER instead. Leave the default.",
      },
      // Standard Railway Postgres variables, so other services and tools can reference them (${{epush-db.DATABASE_URL}}).
      PGHOST: {
        value: "${{RAILWAY_PRIVATE_DOMAIN}}",
        description: "Private-network hostname of this database. Filled in automatically; do not change.",
      },
      PGPORT: {
        value: "5432",
        description: "Port PostgreSQL listens on. Leave as 5432.",
      },
      PGUSER: {
        value: "epush",
        description: "PostgreSQL role the app and external tools (DataGrip, DBeaver) connect as. It owns the database but is not a superuser. Leave the default unless you need another name.",
      },
      PGPASSWORD: {
        value: "${{secret(32)}}",
        description: "Password of PGUSER. Generated automatically and shared with the web service by reference, so leave it as is.",
      },
      PGDATABASE: {
        value: "${{POSTGRES_DB}}",
        description: "Standard libpq alias of POSTGRES_DB. Filled in automatically; do not change.",
      },
      DATABASE_URL: {
        value: "postgresql://${{PGUSER}}:${{PGPASSWORD}}@${{PGHOST}}:${{PGPORT}}/${{PGDATABASE}}",
        description: "Connection URL over Railway's private network, for services in this project. Filled in automatically; do not change.",
      },
      DATABASE_PUBLIC_URL: {
        value: "postgresql://${{PGUSER}}:${{PGPASSWORD}}@${{RAILWAY_TCP_PROXY_DOMAIN}}:${{RAILWAY_TCP_PROXY_PORT}}/${{PGDATABASE}}?sslmode=require",
        description: "Connection URL for outside tools (DataGrip, DBeaver, psql) through the public TCP proxy. Paste it into your client as is. Filled in automatically; do not change.",
      },
    },
    tcpProxies: ["5432"],                                 // public endpoint for DataGrip, DBeaver, psql, etc.
    volumeMounts: { "/var/lib/postgresql/data": volume("pg-data") },
  });

  const web = service("epushserver", {
    source: github(REPO),                                 // builds the root Dockerfile
    build: { builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    deploy: { restartPolicyType: "ALWAYS" },
    healthcheck: "/iclock/",
    healthcheckTimeout: 300,
    tcpProxies: ["8080"],                                 // plain-HTTP port for biometric devices (ADMS)
    env: {
      DB_HOST: {
        value: "${{epush-db.RAILWAY_PRIVATE_DOMAIN}}",
        description: "Private-network hostname of the PostgreSQL service. Filled in automatically; do not change.",
      },
      DB_NAME: {
        value: "${{epush-db.POSTGRES_DB}}",
        description: "PostgreSQL database the app connects to. Linked to POSTGRES_DB on the epush-db service; do not change.",
      },
      DB_USER: {
        value: "${{epush-db.PGUSER}}",
        description: "PostgreSQL user the app connects as. Linked to PGUSER on the epush-db service; do not change.",
      },
      DB_PASSWORD: {
        value: "${{epush-db.PGPASSWORD}}",
        description: "PostgreSQL password the app connects with. Linked to the generated PGPASSWORD on the epush-db service; do not change.",
      },
      ADMIN_USERNAME: {
        value: "${{secret(12, \"abcdefghijklmnopqrstuvwxyz\")}}",
        description: "Login name of the ePush web UI admin, applied on first start only. Generated randomly on deploy; read it here, or change it later in the web UI (Admin -> User Info).",
      },
      ADMIN_PASSWORD: {
        value: "${{secret(20)}}",
        description: "Password of the ePush web UI admin, applied on first start only. Generated randomly on deploy; read it here, then change it in the web UI (Admin -> User Info).",
      },
      PORT: {
        value: "8080",
        description: "Port the web UI listens on. Railway routes the public HTTPS domain to it, and it is the same port devices reach through the TCP proxy. Leave as 8080.",
      },
      TZ: {
        value: "Asia/Kolkata",
        description: "Time zone of the app and its logs, as an IANA name (e.g. Asia/Kolkata, UTC). Set it to where your devices are, because attendance timestamps depend on it.",
      },
      JAVA_OPTS: {
        value: "-Xms256m -Xmx1g -XX:+ExitOnOutOfMemoryError",
        description: "JVM options for Tomcat. -Xmx1g caps the Java heap at 1 GB; raise it (e.g. -Xmx2g) for many devices or large logs, and keep -XX:+ExitOnOutOfMemoryError so the service restarts instead of hanging.",
      },
    },
    volumeMounts: { "/data": volume("web-data") },
  });

  return project("epushserver", { resources: [db, web] });
});
