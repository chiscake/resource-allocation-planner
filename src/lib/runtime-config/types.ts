/** Runtime connection settings (Tauri override; web uses baked Vite env). */
export type RuntimeConnectionConfig = {
  supabaseUrl: string;
  publishableKey: string;
};

export type ConfigValidationError =
  'url_empty' | 'url_invalid' | 'url_bad_protocol' | 'key_service_role' | 'key_sb_secret';

export type WipeKind = 'none' | 'sign_out' | 'sign_out_and_clear_idb';
