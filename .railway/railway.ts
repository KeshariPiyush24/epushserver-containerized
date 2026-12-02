// Railway project definition. Docker Compose users (EC2/VPS) can ignore this folder.
// Preview: `railway config plan`   Apply: `railway config apply` (see README, "Deploy on Railway").
import { defineRailway, github, project, service, volume } from "railway/iac";

// Set to the GitHub repo that contains this project.
const REPO = "KeshariPiyush24/epushserver-containerized";

// Everything else (DB name/user/port, timezone, PGDATA, single-volume mode) defaults inside the images.
export default defineRailway(() => {
  const db = service("db", {
    source: github(REPO, { rootDirectory: "/db" }),       // builds db/Dockerfile (schema baked in)
    build: { builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    deploy: { restartPolicyType: "ALWAYS" },
    env: {
      POSTGRES_PASSWORD: "${{secret(32)}}",               // Railway generates a random value once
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
      DB_HOST: db.env.RAILWAY_PRIVATE_DOMAIN,
      DB_PASSWORD: db.env.POSTGRES_PASSWORD,
    },
    volumeMounts: { "/data": volume("web-data") },
  });

  return project("epushserver", { resources: [db, web] });
});
