// Railway project definition. Docker Compose users (EC2/VPS) can ignore this folder.
// Preview: `railway config plan`   Apply: `railway config apply` (see README, "Deploy on Railway").
import { defineRailway, github, project, service, volume } from "railway/iac";

// Set to the GitHub repo that contains this project.
const REPO = "KeshariPiyush24/epushserver-containerized";

// Every variable has a description: Railway shows it next to the input when someone deploys the template.
// Cross-service values use the "${{service.VAR}}" string form because a typed db.env.X reference cannot carry a description.
export default defineRailway(() => {
  const db = service("db", {
    source: github(REPO, { rootDirectory: "/db" }),       // builds db/Dockerfile (schema baked in)
    build: { builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    deploy: { restartPolicyType: "ALWAYS" },
    env: {
      POSTGRES_PASSWORD: {
        value: "${{secret(32)}}",                          // Railway generates a random value once
        description: "Password of the PostgreSQL user. Generated automatically on deploy and shared with the web service by reference, so leave it as is.",
      },
      POSTGRES_DB: {
        value: "epushserver",
        description: "Name of the PostgreSQL database created on first start and used by the ePush app. Leave the default unless you need another name.",
      },
      POSTGRES_USER: {
        value: "epush",
        description: "PostgreSQL user (also its superuser) created on first start and used by the ePush app. Leave the default unless you need another name.",
      },
      PGDATA: {
        value: "/var/lib/postgresql/data/pgdata",
        description: "Folder where PostgreSQL stores its data. Must be a subfolder of the volume mount, because a fresh Railway volume contains lost+found and PostgreSQL rejects it. Do not change.",
      },
    },
    volumeMounts: { "/var/lib/postgresql/data": volume("pg-data") },
  });

  const web = service("web", {
    source: github(REPO),                                 // builds the root Dockerfile
    build: { builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    deploy: { restartPolicyType: "ALWAYS" },
    healthcheck: "/iclock/",
    healthcheckTimeout: 300,
    tcpProxies: ["8080"],                                 // plain-HTTP port for biometric devices
    env: {
      DB_HOST: {
        value: "${{db.RAILWAY_PRIVATE_DOMAIN}}",
        description: "Private-network hostname of the PostgreSQL service. Filled in automatically; do not change.",
      },
      DB_PORT: {
        value: "5432",
        description: "Port PostgreSQL listens on inside Railway's private network. Leave as 5432.",
      },
      DB_NAME: {
        value: "${{db.POSTGRES_DB}}",
        description: "PostgreSQL database the app connects to. Linked to POSTGRES_DB on the db service; do not change.",
      },
      DB_USER: {
        value: "${{db.POSTGRES_USER}}",
        description: "PostgreSQL user the app connects as. Linked to POSTGRES_USER on the db service; do not change.",
      },
      DB_PASSWORD: {
        value: "${{db.POSTGRES_PASSWORD}}",
        description: "PostgreSQL password the app connects with. Linked to the generated POSTGRES_PASSWORD on the db service; do not change.",
      },
      DATA_DIR: {
        value: "/data",
        description: "Mount path of the web volume. On start the app links its device-files and attendance-photo folders into it so they survive redeploys. Must match the volume mount path; do not change.",
      },
      PORT: {
        value: "8080",
        description: "Port the web UI listens on. Railway routes the public HTTPS domain to it, and it is the same port devices reach through the TCP proxy. Leave as 8080.",
      },
      TZ: {
        value: "Asia/Kolkata",
        description: "Time zone of the app and its logs, as an IANA name (e.g. Asia/Kolkata, UTC). Set it to where your devices are, because attendance timestamps depend on it.",
      },
    },
    volumeMounts: { "/data": volume("web-data") },
  });

  return project("epushserver", { resources: [db, web] });
});
