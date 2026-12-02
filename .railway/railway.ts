// Railway project definition. Docker Compose users (EC2/VPS) can ignore this folder.
// Preview: `railway config plan`   Apply: `railway config apply` (see README, "Deploy on Railway").
import { defineRailway, github, preserve, project, service, volume } from "railway/iac";

// Set to the GitHub repo that contains this project.
const REPO = "YOUR_GITHUB_USER/epushserver-containerized";

export default defineRailway(() => {
  const db = service("db", {
    source: github(REPO, { rootDirectory: "/db" }),       // builds db/Dockerfile (schema baked in)
    build: { builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    deploy: { restartPolicyType: "ALWAYS" },
    env: {
      POSTGRES_DB: "epushserver",
      POSTGRES_USER: "epush",
      POSTGRES_PASSWORD: preserve(),                      // set once: see README
      // A fresh Railway volume contains lost+found; Postgres needs an empty folder.
      PGDATA: "/var/lib/postgresql/data/pgdata",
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
      PORT: "8080",                                       // port Railway's healthcheck probes
      DB_HOST: db.env.RAILWAY_PRIVATE_DOMAIN,
      DB_PORT: "5432",
      DB_NAME: "epushserver",
      DB_USER: "epush",
      DB_PASSWORD: db.env.POSTGRES_PASSWORD,
      TZ: "Asia/Kolkata",
      DATA_DIR: "/data",                                  // Railway allows one volume per service
    },
    volumeMounts: { "/data": volume("web-data") },
  });

  return project("epushserver", { resources: [db, web] });
});
