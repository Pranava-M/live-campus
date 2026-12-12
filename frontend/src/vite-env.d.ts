/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the backend when it is not served from the same origin, e.g. https://api.example.com */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
