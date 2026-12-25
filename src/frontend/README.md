# AUREVIX frontend

One React application serves all seven roles. Each role has a folder in `src/modules/`.

## Commands

Run these from `src/frontend`.

| Command | Purpose |
| --- | --- |
| `npm ci` | Install the locked dependencies |
| `npm run dev` | Start the development server on port 5173 |
| `npm run build` | Check types and create the production build |
| `npm test` | Run the unit tests |
| `npm run test:typecheck` | Check the types used in the tests |
| `npm run lint` | Run ESLint |

`VITE_APP_MODE` selects `real` or `demo`. Requests to `/api` go to the backend on port 5201 (see `vite.config.ts`).

## More information

- [Project setup](../../README.md)
- [Project structure](../../docs/project-structure.md)
- [Demo mode](../../docs/demo-mode.md)
- [Purchasing module](src/modules/purchasing/README.md)
