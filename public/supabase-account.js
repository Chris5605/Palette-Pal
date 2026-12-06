(() => {
  let supabase = null;
  let currentUser = null;
  let initialized = false;

  function normalizeItem(item) {
    return {
      id: item.id,
      name: item.name.trim(),
      category: item.category,
      color: item.color.toUpperCase(),
      notes: item.notes.trim(),
    };
  }

  function itemKey(item) {
    return [
      item.name.trim().toLowerCase(),
      item.category,
      item.color.trim().toLowerCase(),
      item.notes.trim().toLowerCase(),
    ].join("|");
  }

  function dedupeAndMerge(localItems, remoteItems) {
    const merged = [];
    const keys = new Set();
    for (const item of [...remoteItems, ...localItems]) {
      if (!item) continue;
      const normalized = normalizeItem(item);
      const key = itemKey(normalized);
      if (keys.has(key)) continue;
      keys.add(key);
      merged.push(normalized);
    }
    return merged;
  }

  function emitAccountChange() {
    window.dispatchEvent(new CustomEvent("palette-pal-account-change", {
      detail: { user: currentUser, supabase },
    }));
  }

  function setStatus(container, message) {
    const status = container.querySelector("[data-account-status]");
    if (status) status.textContent = message;
  }

  async function signIn(container) {
    const emailInput = container.querySelector("[data-account-email]");
    const email = emailInput.value.trim();
    if (!email) {
      setStatus(container, "Enter your email address.");
      return;
    }
    const redirectTo = `${window.location.origin}/`;
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirectTo },
    });
    setStatus(container, error ? error.message : "Check your email for a sign-in link.");
  }

  async function signOut(container) {
    const { error } = await supabase.auth.signOut();
    if (error) setStatus(container, error.message);
  }

  function render(container) {
    if (!supabase) {
      container.innerHTML = '<span data-account-status>Account unavailable</span>';
      return;
    }
    if (currentUser) {
      const email = currentUser.email || "Signed in";
      container.innerHTML = `
        <span class="account-email" title="${email.replace(/"/g, "&quot;")}">${email}</span>
        <button type="button" class="account-button" data-account-signout>Sign out</button>
        <span class="account-status" data-account-status></span>
      `;
      container.querySelector("[data-account-signout]").addEventListener("click", () => void signOut(container));
      return;
    }
    container.innerHTML = `
      <form class="account-form" data-account-form>
        <label class="visually-hidden" for="account-email">Email address</label>
        <input id="account-email" data-account-email type="email" autocomplete="email" maxlength="254" placeholder="Email for magic link">
        <button type="submit" class="account-button">Sign in</button>
      </form>
      <span class="account-status" data-account-status></span>
    `;
    container.querySelector("[data-account-form]").addEventListener("submit", (event) => {
      event.preventDefault();
      void signIn(container);
    });
  }

  async function syncCloset() {
    if (!supabase || !currentUser) return null;
    const localItems = window.PalettePalCloset.load();
    const { data, error } = await supabase
      .from("closet_items")
      .select("id,name,category,color,notes")
      .eq("user_id", currentUser.id)
      .order("created_at", { ascending: true });
    if (error) throw error;
    const remoteItems = (data || []).map(normalizeItem);
    const mergedItems = dedupeAndMerge(localItems, remoteItems);
    const rows = mergedItems.map((item) => ({
      id: item.id,
      user_id: currentUser.id,
      name: item.name,
      category: item.category,
      color: item.color,
      notes: item.notes,
      updated_at: new Date().toISOString(),
    }));
    if (rows.length) {
      const { error: upsertError } = await supabase
        .from("closet_items")
        .upsert(rows, { onConflict: "id" });
      if (upsertError) throw upsertError;
    }
    window.PalettePalCloset.save(mergedItems);
    return mergedItems;
  }

  async function saveClosetItem(item) {
    if (!supabase || !currentUser) return;
    const { error } = await supabase
      .from("closet_items")
      .upsert({
        id: item.id,
        user_id: currentUser.id,
        name: item.name,
        category: item.category,
        color: item.color,
        notes: item.notes,
        updated_at: new Date().toISOString(),
      }, { onConflict: "id" });
    if (error) throw error;
  }

  async function deleteClosetItem(id) {
    if (!supabase || !currentUser) return;
    const { error } = await supabase
      .from("closet_items")
      .delete()
      .eq("id", id)
      .eq("user_id", currentUser.id);
    if (error) throw error;
  }

  async function loadProfile() {
    if (!supabase || !currentUser) return null;
    const { data, error } = await supabase
      .from("color_profiles")
      .select("vision_type")
      .eq("user_id", currentUser.id)
      .maybeSingle();
    if (error) throw error;
    return data?.vision_type || null;
  }

  async function saveProfile(visionType) {
    if (!supabase || !currentUser) return;
    const { error } = await supabase
      .from("color_profiles")
      .upsert({
        user_id: currentUser.id,
        vision_type: visionType,
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id" });
    if (error) throw error;
  }

  async function initialize() {
    if (initialized) return;
    initialized = true;
    const containers = [...document.querySelectorAll("[data-account-controls]")];
    const configResponse = await fetch("/api/config");
    if (!configResponse.ok) {
      containers.forEach((container) => {
        container.innerHTML = '<span data-account-status>Account unavailable</span>';
      });
      return;
    }
    const config = await configResponse.json();
    supabase = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
    const { data: { session } } = await supabase.auth.getSession();
    currentUser = session?.user || null;
    containers.forEach((container) => render(container));
    supabase.auth.onAuthStateChange((_event, session) => {
      currentUser = session?.user || null;
      containers.forEach((container) => render(container));
      void syncCloset()
        .then((items) => emitAccountChange(items))
        .catch((error) => {
          console.error("Could not sync the closet:", error);
          emitAccountChange();
        });
    });
    if (currentUser) {
      void syncCloset()
        .then((items) => emitAccountChange(items))
        .catch((error) => {
          console.error("Could not sync the closet:", error);
          emitAccountChange();
        });
    } else {
      emitAccountChange();
    }
  }

  window.PalettePalAccount = {
    initialize,
    getUser: () => currentUser,
    syncCloset,
    saveClosetItem,
    deleteClosetItem,
    loadProfile,
    saveProfile,
  };
  void initialize();
})();
