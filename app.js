
const config = window.LIBRARY_CONFIG || {};

const hasConfig =
  config.supabaseUrl &&
  config.supabaseAnonKey &&
  !config.supabaseUrl.startsWith("YOUR_") &&
  !config.supabaseAnonKey.startsWith("YOUR_");

const supabaseClient = hasConfig
  ? window.supabase.createClient(
      config.supabaseUrl,
      config.supabaseAnonKey
    )
  : null;

let resources = [];
let activeCategory = "all";

const $ = (id) => document.getElementById(id);

function showMessage(message, isError = false) {
  const box = $("formMessage");
  if (!box) return;

  box.textContent = message;
  box.style.color = isError ? "#c0392b" : "#16794b";
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function categoryName(category) {
  const names = {
    stl: "نموذج ثلاثي الأبعاد",
    books: "كتاب",
    research: "بحث علمي",
    design: "تصميم ميكانيكي",
    manufacturing: "تصنيع"
  };

  return names[category] || "ملف هندسي";
}

async function loadResources() {
  const grid = $("resourceGrid");

  if (!supabaseClient) {
    grid.innerHTML = `
      <div class="loading-message">
        المكتبة بانتظار ربط قاعدة البيانات Supabase.
      </div>
    `;
    return;
  }

  grid.innerHTML = `
    <div class="loading-message">جاري تحميل الملفات...</div>
  `;

  const { data, error } = await supabaseClient
    .from("resources")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error(error);
    grid.innerHTML = `
      <div class="loading-message">
        تعذر تحميل الملفات. تحقق من إعدادات قاعدة البيانات.
      </div>
    `;
    return;
  }

  resources = data || [];
  renderResources();
}

function renderResources() {
  const grid = $("resourceGrid");
  const search = ($("searchInput")?.value || "").toLowerCase();

  const filtered = resources.filter((item) => {
    const matchesCategory =
      activeCategory === "all" ||
      item.category === activeCategory;

    const matchesSearch =
      (item.title || "").toLowerCase().includes(search) ||
      (item.author || "").toLowerCase().includes(search) ||
      (item.description || "").toLowerCase().includes(search);

    return matchesCategory && matchesSearch;
  });

  if (!filtered.length) {
    grid.innerHTML = `
      <div class="loading-message">
        لا توجد ملفات مطابقة حالياً.
      </div>
    `;
    return;
  }

  grid.innerHTML = filtered.map((item) => `
    <article class="resource-card"
      style="background:white;border:1px solid #e2ebe5;border-radius:14px;padding:20px;box-shadow:0 5px 20px rgba(20,70,43,.05)">

      <div style="font-size:30px;margin-bottom:10px">
        ${item.category === "stl" ? "🧊" : "📄"}
      </div>

      <span style="color:#16794b;font-size:12px;font-weight:bold">
        ${escapeHTML(categoryName(item.category))}
      </span>

      <h3 style="margin:8px 0">
        ${escapeHTML(item.title)}
      </h3>

      <p style="color:#718078;font-size:13px">
        ${escapeHTML(item.description || "لا يوجد وصف")}
      </p>

      <p style="color:#718078;font-size:12px;margin:8px 0">
        ${escapeHTML(item.author || "")}
      </p>

      <button class="primary-button"
        style="width:100%;margin-top:12px"
        data-open="${escapeHTML(item.id)}">
        ${item.category === "stl" ? "عرض المجسم" : "عرض وتحميل"}
      </button>

    </article>
  `).join("");

  grid.querySelectorAll("[data-open]").forEach((button) => {
    button.addEventListener("click", () => {
      const item = resources.find(
        (resource) => String(resource.id) === button.dataset.open
      );

      if (item) openResource(item);
    });
  });
}

async function openResource(item) {
  if (!supabaseClient) return;

  const { data, error } = await supabaseClient
    .storage
    .from("library-files")
    .createSignedUrl(item.file_path, 3600);

  if (error || !data?.signedUrl) {
    alert("تعذر فتح الملف.");
    return;
  }

  const url = data.signedUrl;

  if (item.category === "stl") {
    $("viewerTitle").textContent = item.title;
    $("viewerDownload").href = url;
    $("viewerDownload").download = item.title + ".stl";
    $("viewerModal").classList.add("show");

    if (window.showSTL) {
      window.showSTL(url);
    } else {
      alert("عارض STL لم يجهز بعد. أعد تحميل الصفحة.");
    }
  } else {
    window.open(url, "_blank", "noopener");
  }
}

function setupCategories() {
  document.querySelectorAll(".filter-button").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".filter-button")
        .forEach((item) => item.classList.remove("active"));

      button.classList.add("active");
      activeCategory = button.dataset.category;

      renderResources();
    });
  });
}

function setupModals() {
  $("adminOpen")?.addEventListener("click", () => {
    $("adminModal").classList.add("show");
  });

  $("adminClose")?.addEventListener("click", () => {
    $("adminModal").classList.remove("show");
  });

  $("viewerClose")?.addEventListener("click", () => {
    $("viewerModal").classList.remove("show");
  });

  ["adminModal", "viewerModal"].forEach((id) => {
    $(id)?.addEventListener("click", (event) => {
      if (event.target === $(id)) {
        $(id).classList.remove("show");
      }
    });
  });
}

async function checkAdmin() {
  if (!supabaseClient) return;

  const { data } = await supabaseClient.auth.getSession();

  if (data?.session) {
    $("loginForm").hidden = true;
    $("adminPanel").hidden = false;
  }
}

async function loginAdmin(event) {
  event.preventDefault();

  if (!supabaseClient) {
    showMessage("يجب إعداد Supabase أولاً.", true);
    return;
  }

  const email = $("adminEmail").value.trim();
  const password = $("adminPassword").value;

  const { error } = await supabaseClient.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    showMessage("فشل تسجيل الدخول: " + error.message, true);
    return;
  }

  const { data: userData } = await supabaseClient.auth.getUser();

  const { data: admin } = await supabaseClient
    .from("admins")
    .select("user_id")
    .eq("user_id", userData.user.id)
    .maybeSingle();

  if (!admin) {
    await supabaseClient.auth.signOut();
    showMessage("هذا الحساب ليس لديه صلاحية المسؤول.", true);
    return;
  }

  $("loginForm").hidden = true;
  $("adminPanel").hidden = false;

  showMessage("تم تسجيل الدخول بنجاح.");
}

async function uploadResource(event) {
  event.preventDefault();

  if (!supabaseClient) {
    showMessage("يجب ربط قاعدة البيانات أولاً.", true);
    return;
  }

  const title = $("docTitle").value.trim();
  const author = $("docAuthor").value.trim();
  const category = $("docCategory").value;
  const description = $("docDescription").value.trim();
  const file = $("docFile").files[0];

  if (!file) {
    showMessage("اختر ملفاً أولاً.", true);
    return;
  }

  const extension = file.name.split(".").pop().toLowerCase();

  if (
    (category === "stl" && extension !== "stl") ||
    (category !== "stl" && extension !== "pdf")
  ) {
    showMessage("نوع الملف لا يتوافق مع التصنيف المختار.", true);
    return;
  }

  const allowedTypes = ["stl", "pdf"];

  if (!allowedTypes.includes(extension)) {
    showMessage("المسموح حالياً ملفات STL وPDF فقط.", true);
    return;
  }

  const button = $("uploadForm").querySelector("button[type=submit]");
  button.disabled = true;
  showMessage("جاري رفع الملف...");

  try {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const filePath = `${Date.now()}-${safeName}`;

    const { error: uploadError } = await supabaseClient
      .storage
      .from("library-files")
      .upload(filePath, file);

    if (uploadError) throw uploadError;

    const { error: insertError } = await supabaseClient
      .from("resources")
      .insert({
        title,
        author,
        category,
        description,
        file_path: filePath
      });

    if (insertError) {
      await supabaseClient.storage
        .from("library-files")
        .remove([filePath]);

      throw insertError;
    }

    $("uploadForm").reset();
    showMessage("تم رفع الملف بنجاح.");
    await loadResources();

  } catch (error) {
    console.error(error);
    showMessage("حدث خطأ أثناء الرفع: " + error.message, true);
  } finally {
    button.disabled = false;
  }
}

async function logoutAdmin() {
  if (!supabaseClient) return;

  await supabaseClient.auth.signOut();

  $("loginForm").hidden = false;
  $("adminPanel").hidden = true;

  showMessage("تم تسجيل الخروج.");
}

document.addEventListener("DOMContentLoaded", () => {
  setupCategories();
  setupModals();

  $("searchInput")?.addEventListener("input", renderResources);

  $("adminLoginForm")?.addEventListener("submit", loginAdmin);
  $("uploadForm")?.addEventListener("submit", uploadResource);
  $("signOut")?.addEventListener("click", logoutAdmin);

  checkAdmin();
  loadResources();
});
        
