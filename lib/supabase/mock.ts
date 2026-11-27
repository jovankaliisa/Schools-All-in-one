type Row = Record<string, unknown>;

const DEMO_SCHOOL_ID = "00000000-0000-0000-0000-000000000001";
const DEMO_USER_ID = "00000000-0000-0000-0000-000000000101";

const tables: Record<string, Row[]> = {
  profiles: [
    {
      id: DEMO_USER_ID,
      school_id: DEMO_SCHOOL_ID,
      full_name: "Jovan Kalisa",
      role: "school_admin",
    },
  ],
  schools: [
    {
      id: DEMO_SCHOOL_ID,
      name: "PROCA Demo Academy",
    },
  ],
  devices: [
    { id: "dev-1", school_id: DEMO_SCHOOL_ID, device_name: "LAB-1-PC01", status: "online" },
    { id: "dev-2", school_id: DEMO_SCHOOL_ID, device_name: "LAB-1-PC02", status: "online" },
    { id: "dev-3", school_id: DEMO_SCHOOL_ID, device_name: "LAB-2-PC01", status: "offline" },
  ],
  device_policies: [
    {
      id: "pol-1",
      school_id: DEMO_SCHOOL_ID,
      device_id: "dev-1",
      lockdown_enabled: true,
      allow_task_manager: false,
      allow_control_panel: false,
      allow_settings: false,
      allow_powershell: false,
      allow_command_prompt: false,
      allow_usb_storage: false,
      allow_windows_store: false,
      allow_task_switching: false,
      block_social_media: true,
      enforce_browser_profile: true,
      updated_at: new Date().toISOString(),
    },
  ],
  app_whitelist: [
    { id: "app-1", school_id: DEMO_SCHOOL_ID, app_name: "Google Chrome", enabled: true },
    { id: "app-2", school_id: DEMO_SCHOOL_ID, app_name: "AccessUg Portal", enabled: true },
    { id: "app-3", school_id: DEMO_SCHOOL_ID, app_name: "Microsoft Word", enabled: true },
    { id: "app-4", school_id: DEMO_SCHOOL_ID, app_name: "Calculator", enabled: true },
  ],
  blocked_domains: [
    { id: "dom-1", school_id: DEMO_SCHOOL_ID, domain: "web.whatsapp.com", enabled: true },
    { id: "dom-2", school_id: DEMO_SCHOOL_ID, domain: "discord.com", enabled: true },
  ],
};

function createQueryBuilder(tableName: string) {
  const filters: Array<[string, unknown]> = [];
  let orderBy: { col: string; ascending: boolean } | null = null;
  let maxRows: number | null = null;
  let headOnly = false;
  let mutation: { type: "insert" | "update"; payload: Row } | null = null;

  const execute = (): { data: Row[] | null; count: number; error: null } => {
    const store = tables[tableName] ?? [];

    if (mutation?.type === "insert") {
      const inserted: Row = {
        id: `${tableName}-${Date.now()}`,
        updated_at: new Date().toISOString(),
        ...mutation.payload,
      };
      store.push(inserted);
      return { data: [inserted], count: 1, error: null };
    }

    if (mutation?.type === "update") {
      const updatedRows: Row[] = [];
      for (const row of store) {
        if (filters.every(([col, val]) => row[col] === val)) {
          Object.assign(row, mutation.payload, { updated_at: new Date().toISOString() });
          updatedRows.push(row);
        }
      }
      return { data: updatedRows, count: updatedRows.length, error: null };
    }

    let rows = store.filter((row) => filters.every(([col, val]) => row[col] === val));
    if (orderBy) {
      const { col, ascending } = orderBy;
      rows = [...rows].sort((a, b) => {
        const av = String(a[col] ?? "");
        const bv = String(b[col] ?? "");
        return ascending ? av.localeCompare(bv) : bv.localeCompare(av);
      });
    }
    const count = rows.length;
    if (maxRows !== null) {
      rows = rows.slice(0, maxRows);
    }
    return { data: headOnly ? null : rows, count, error: null };
  };

  const builder = {
    select(_columns?: string, options?: { count?: string; head?: boolean }) {
      if (options?.head) headOnly = true;
      return builder;
    },
    eq(col: string, val: unknown) {
      filters.push([col, val]);
      return builder;
    },
    order(col: string, opts?: { ascending?: boolean }) {
      orderBy = { col, ascending: opts?.ascending ?? true };
      return builder;
    },
    limit(n: number) {
      maxRows = n;
      return builder;
    },
    insert(payload: Row) {
      mutation = { type: "insert", payload };
      return builder;
    },
    update(payload: Row) {
      mutation = { type: "update", payload };
      return builder;
    },
    async single() {
      const res = execute();
      const first = res.data?.[0] ?? null;
      return {
        data: first as any,
        error: first ? null : { message: "No matching record found" },
      };
    },
    async maybeSingle() {
      const res = execute();
      return {
        data: (res.data?.[0] ?? null) as any,
        error: null,
      };
    },
    then<TResult1 = { data: any; count: number; error: null }, TResult2 = never>(
      onfulfilled?: ((value: { data: any; count: number; error: null }) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
    ) {
      return Promise.resolve(execute()).then(onfulfilled, onrejected);
    },
  };

  return builder;
}

export function createMockSupabaseClient(isSignedOut = false) {
  return {
    auth: {
      async getClaims() {
        if (isSignedOut) {
          return { data: null, error: { message: "Signed out" } };
        }
        return { data: { claims: { sub: DEMO_USER_ID } }, error: null };
      },
      async signInWithPassword({ email }: { email: string; password: string }) {
        if (typeof document !== "undefined") {
          document.cookie = "proca_demo_signed_out=; path=/; max-age=0";
        }
        if (email) {
          tables.profiles[0].full_name = email.split("@")[0];
        }
        return { data: { user: { id: DEMO_USER_ID, email } }, error: null };
      },
      async signInWithOAuth() {
        if (typeof document !== "undefined") {
          document.cookie = "proca_demo_signed_out=; path=/; max-age=0";
        }
        return { data: { url: "/" }, error: null };
      },
      async exchangeCodeForSession() {
        return { data: { session: { user: { id: DEMO_USER_ID } } }, error: null };
      },
      async signOut() {
        if (typeof document !== "undefined") {
          document.cookie = "proca_demo_signed_out=1; path=/; max-age=3600";
        }
        return { error: null };
      },
    },
    from(tableName: string) {
      return createQueryBuilder(tableName);
    },
    channel(_name: string) {
      const ch = {
        on() {
          return ch;
        },
        subscribe() {
          return ch;
        },
      };
      return ch;
    },
    async removeChannel() {
      return "ok";
    },
  };
}
