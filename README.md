# MATERNIA

Prototipo académico de un sistema de información para un consultorio obstétrico particular. Centraliza la historia clínica, apoya el seguimiento de embarazo y de planificación familiar con reglas aprobadas por la obstetra y comunica, solo con consentimiento, recordatorios y recomendaciones por Telegram.

MATERNIA no diagnostica, no prescribe ni reemplaza el criterio profesional. Se desarrolla y se demuestra solo con datos ficticios y no está validado para uso clínico.

## Quiénes lo usan

- Obstetra: atiende, registra consultas, aprueba cuentas y reglas, autoriza mensajes.
- Enfermería: busca y registra pacientes nuevas, corrige datos iniciales y vincula el Telegram.
- Administrador técnico: solicita y gestiona cuentas, consulta la bitácora. No accede a datos clínicos.
- La paciente no tiene cuenta: recibe mensajes por Telegram si lo autoriza.

## Arquitectura

```text
Navegador ──► Gateway (nginx) ──┬─► Identidad       :3001  ─► maternia_identidad
                                ├─► Clínico         :3002  ─► maternia_clinico  ──(outbox)──┐
                                └─► Comunicaciones  :3003  ─► maternia_comunicaciones ◄──────┘
                                                              └─► Telegram (Bot API)
```

Detalle y justificación en [docs/Sprint 7](docs/Sprint%207/Sprint%207.md).

## Inicio local

Requisitos: Node 22, Docker con Compose.

```bash
npm install
```

```bash
npm run preparar
```

```bash
docker compose up -d db mailpit
```

```bash
npm run generate && npm run build:shared && npm run db:migrate && npm run db:seed
```

```bash
npm run dev
```

Abrir http://127.0.0.1:5173. `npm run preparar` crea `.env` con secretos aleatorios; la contraseña de las cuentas de demostración es `SEED_PASSWORD` dentro de ese archivo. Cuentas: `obstetra@maternia.test`, `enfermeria@maternia.test` y `admin@maternia.test`. Los correos de activación se leen en Mailpit: http://127.0.0.1:8125.

Si algún puerto está ocupado, se cambian en `.env` (`POSTGRES_PORT`, `SMTP_PORT`, `MAILPIT_WEB_PORT`, `*_PORT`).

## Pila completa en contenedores

```bash
docker compose --profile app up -d --build --wait
```

```bash
docker compose --profile app run --rm sembrar-identidad && docker compose --profile app run --rm sembrar-clinico
```

La aplicación queda en http://127.0.0.1:8080 (o el valor de `GATEWAY_PORT`).

## Pruebas

```bash
npm test
```

```bash
npm run test:integration
```

```bash
npm run test:e2e
```

Las de integración usan las bases del `docker compose up -d db`. El extremo a extremo necesita la aplicación en marcha y usa Chromium (`PLAYWRIGHT_CHROMIUM_PATH` apunta a uno ya instalado; si no, `npx playwright install chromium`). Resultados y cobertura en [Pruebas y calidad](docs/Sprint%207/4%20-%20Pruebas%20y%20calidad.md).

## Ramas

`desarrollo` recibe los cambios, `pruebas` integra y ejecuta el recorrido completo, `master` conserva las versiones y publica las imágenes. Ver [CI/CD](docs/Sprint%207/5%20-%20CI-CD.md).

## Documentación

- [Sprint 0](docs/Sprint%200/Sprint%200.md): alcance, arquitectura inicial, modelo y estados.
- Sprints 1 a 6: historial del prototipo anterior; la arquitectura vigente es la del Sprint 7.
- [Sprint 7](docs/Sprint%207/Sprint%207.md): rediseño integral.

## Fuera de alcance

Portal de pacientes, inventario, farmacia, facturación, agenda completa, diagnóstico o prescripción automáticos e integración hospitalaria.
