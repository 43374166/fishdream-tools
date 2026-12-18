/**
 * Namespace Env
 *
 * It is used to declare the type of the import.meta object
 */
declare namespace Env {
  /** Interface for import.meta */
  interface ImportMeta extends ImportMetaEnv {
    /** The base url of the application */
    readonly VITE_BASE_URL: string;
    /** The title of the application */
    readonly VITE_APP_TITLE: string;
    /** The description of the application */
    readonly VITE_APP_DESC: string;
    /** Login page rotating keywords, separated by "," (optional) */
    readonly VITE_APP_KEYWORDS?: string;
    /** The api prefix used by the dev proxy / production gateway */
    readonly VITE_APP_BASE_API: string;
    /** CDN base url used at build time */
    readonly VITE_CDN_BASE_URL?: string;
    /** backend service base url */
    readonly VITE_SERVICE_BASE_URL: string;
    /**
     * success code of backend service
     *
     * when the code is received, the request is successful
     */
    readonly VITE_SERVICE_SUCCESS_CODE: string;
    /**
     * logout codes of backend service
     *
     * when the code is received, the user will be logged out and redirected to login page
     *
     * use "," to separate multiple codes
     */
    readonly VITE_SERVICE_LOGOUT_CODES: string;
    /**
     * modal logout codes of backend service
     *
     * when the code is received, the user will be logged out by displaying a modal
     *
     * use "," to separate multiple codes
     */
    readonly VITE_SERVICE_MODAL_LOGOUT_CODES: string;
    /**
     * token expired codes of backend service
     *
     * when the code is received, it will refresh the token and resend the request
     *
     * use "," to separate multiple codes
     */
    readonly VITE_SERVICE_EXPIRED_TOKEN_CODES: string;
    /**
     * other backend service base url
     *
     * the value is a json
     */
    readonly VITE_OTHER_SERVICE_BASE_URL: string;
    /**
     * Whether to enable the http proxy
     *
     * Only valid in the development environment
     */
    readonly VITE_HTTP_PROXY?: CommonType.YesOrNo;
    /** Whether to build with sourcemap */
    readonly VITE_SOURCE_MAP?: CommonType.YesOrNo;
    /** Whether to show watermark */
    readonly VITE_WATERMARK?: CommonType.YesOrNo;
    /** show proxy url log in terminal */
    readonly VITE_PROXY_LOG?: CommonType.YesOrNo;
    /** Used to differentiate storage across different domains */
    readonly VITE_STORAGE_PREFIX?: string;
    /** Whether to automatically detect updates after configuring application packaging */
    readonly VITE_AUTOMATICALLY_DETECT_UPDATE?: CommonType.YesOrNo;
    readonly VITE_APP_CLIENT_ID?: string;
    readonly VITE_APP_ENCRYPT?: CommonType.YesOrNo;
    readonly VITE_APP_RSA_PUBLIC_KEY?: string;
    readonly VITE_APP_RSA_PRIVATE_KEY?: string;
    readonly VITE_APP_WEBSOCKET: CommonType.YesOrNo;
    readonly VITE_APP_SSE: CommonType.YesOrNo;
    /** Optional self-hosted @imgly/background-removal model/WASM public path */
    readonly VITE_IMGLY_PUBLIC_PATH?: string;
  }
}

interface ImportMeta {
  readonly env: Env.ImportMeta;
}
