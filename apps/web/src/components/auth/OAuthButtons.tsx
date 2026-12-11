import { baseURL } from "../../api/client";
import { tr } from "../../i18n";

/** Plain <a> tags, not onClick handlers — this has to be a full-page navigation so the browser actually leaves the SPA for the provider's consent screen. */
export function OAuthButtons() {
  return (
    <div className="space-y-2">
      <div className="relative flex items-center py-1">
        <div className="flex-1 border-t border-ink-100" />
        <span className="px-3 text-xs font-semibold uppercase text-ink-400">{tr("Hoặc")}</span>
        <div className="flex-1 border-t border-ink-100" />
      </div>
      <a href={`${baseURL}/user/auth/google?return_to=${encodeURIComponent(window.location.origin)}`} className="btn-secondary flex w-full items-center justify-center gap-2 rounded-xl py-2.5">
        <svg viewBox="0 0 24 24" className="h-4 w-4">
          <path
            fill="#4285F4"
            d="M23.52 12.27c0-.85-.08-1.66-.22-2.44H12v4.62h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.87c2.27-2.09 3.58-5.17 3.58-8.81Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.96-1.07 7.94-2.92l-3.87-3c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.11A12 12 0 0 0 12 24Z"
          />
          <path fill="#FBBC05" d="M5.27 14.27a7.2 7.2 0 0 1 0-4.54v-3.1H1.27a12 12 0 0 0 0 10.75l4-3.11Z" />
          <path
            fill="#EA4335"
            d="M12 4.75c1.76 0 3.34.6 4.59 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.63l4 3.11C6.22 6.87 8.87 4.75 12 4.75Z"
          />
        </svg>
        {tr("Tiếp tục với Google")}
      </a>
    </div>
  );
}
