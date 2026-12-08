import { isDevMode } from '@angular/core';

// En desarrollo (ng serve) se usa el backend local; en producción, /api,
// que Vercel reenvía al backend (ver vercel.json).
export const API_URL = isDevMode() ? 'http://localhost:3000' : '/api';