/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_WORKSHOP_NAME?: string;
  readonly VITE_WORKSHOP_ADDRESS?: string;
  readonly VITE_WORKSHOP_PHONE?: string;
  readonly VITE_WORKSHOP_EMAIL?: string;
  readonly VITE_WORKSHOP_HOURS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
