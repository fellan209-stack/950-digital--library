
const CONFIG = window.LIBRARY_CONFIG;

const supabaseClient = window.supabase.createClient(
  CONFIG.supabaseUrl,
  CONFIG.supabaseAnonKey
);

const BUCKET = "library-files";
const TABLE = "resources";

const $ = (id) => document.getElementById(id);

let resources = [];

document.addEventListener("DOMContentLoaded", () => {
  setupInterface();
  loadResources();
});

function setupInterface() {
  // إظهار لوحة إضافة الملفات للجميع
  if ($("loginForm")) $("loginForm").style.display = "none";
  if ($("adminPanel")) $("adminPanel").style.display = "block";

  if ($("adminOpen")) {
    $("adminOpen").textContent = "إضافة ملف";
    $("adminOpen").addEventListener("click", () => {
      if ($("adminModal")) $("adminModal").style.display = "flex";
    });
  }

  if ($("adminClose")) {
    $("adminClose").addEventListener("click", () => {
      if ($("adminModal")) $("adminModal").style.display = "none";
    });
  }

  if ($("uploadForm")) {
    $("uploadForm").addEventListener("submit", uploadResource);
  }

  if ($("searchInput")) {
    $("searchInput").addEventListener("input", renderResources);
  }

  if ($("viewerClose")) {
    $("viewerClose").addEventListener("click", () => {
      if ($("viewerModal")) $("viewerModal").style.display = "none";
    });
  }
}

// تحميل الملفات
async function loadResources() {
  const grid = $("resourceGrid");

  if (grid) grid.innerHTML = "<p>جاري تحميل الملفات...</p>";

  const { data, error } = await supabaseClient
    .from(TABLE)
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error(error);
    if (grid) grid.innerHTML = "<p>تعذر تحميل الملفات: " + escapeHTML(error.message) + "</p>";
    return;
  }

  resources = data || [];
  renderResources();
}

// عرض الملفات
function renderResources() {
  const grid = $("resourceGrid");
  if (!grid) return;

  const search = ($("searchInput")?.value || "").toLowerCase();

  const filtered = resources.filter((item) => {
    const text = [
      item.title,
      item.author,
      item.category,
      item.description
    ].join(" ").toLowerCase();

    return text.includes(search);
  });

  if (!filtered.length) {
    grid.innerHTML = "<p>لا توجد ملفات حالياً.</p>";
    return;
  }

  grid.innerHTML = filtered.map((item) => `
    <div class="resource-card">
      <h3>${escapeHTML(item.title || "بدون عنوان")}</h3>
      <p>المؤلف: ${escapeHTML(item.author || "غير محدد")}</p>
      <p>التصنيف: ${escapeHTML(item.category || "عام")}</p>
      <p>${escapeHTML(item.description || "")}</p>
      <div class="resource-actions">
        <button type="button" onclick="openResource('${escapeHTML(item.id)}')">
          عرض / تنزيل
        </button>
        <button type="button"
          onclick="deleteResource('${escapeHTML(item.id)}')"
          style="background:#dc3545;color:white;">
          حذف
        </button>
      </div>
    </div>
  `).join("");
}

// إضافة ملف جديد
async function uploadResource(event) {
  event.preventDefault();

  const message = $("formMessage");
  const submitButton = $("uploadForm")?.querySelector('[type="submit"]');

  const title = $("docTitle")?.value.trim();
  const author = $("docAuthor")?.value.trim();
  const category = $("docCategory")?.value;
  const description = $("docDescription")?.value.trim();
  const file = $("docFile")?.files[0];

  if (!title || !file) {
    showMessage("أدخل عنوان الملف واختر ملفاً.", true);
    return;
  }

  const extension = file.name.split(".").pop().toLowerCase();

  if (!["stl", "pdf"].includes(extension)) {
    showMessage("يسمح فقط بملفات STL و PDF.", true);
    return;
  }

  if (file.size > 50 * 1024 * 1024) {
    showMessage("حجم الملف أكبر من 50 MB.", true);
    return;
  }

  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = "جاري الرفع...";
  }

  try {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const filePath = `${Date.now()}_${safeName}`;

    const { error: uploadError } = await supabaseClient
      .storage
      .from(BUCKET)
      .upload(filePath, file, {
        cacheControl: "3600",
        upsert: false
      });

    if (uploadError) throw uploadError;

    const { error: insertError } = await supabaseClient
      .from(TABLE)
      .insert([{
        title,
        author,
        category,
        description,
        file_path: filePath
      }]);

    if (insertError) {
      await supabaseClient.storage.from(BUCKET).remove([filePath]);
      throw insertError;
    }

    showMessage("تم رفع الملف وإضافته إلى المكتبة بنجاح.", false);

    $("uploadForm").reset();
    await loadResources();

  } catch (error) {
    console.error(error);
    showMessage("فشل الرفع: " + error.message, true);
  } finally {
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = "رفع الملف";
    }
  }
}

// فتح الملف
async function openResource(id) {
  const item = resources.find((resource) => String(resource.id) === String(id));
  if (!item) return;

  const { data } = supabaseClient.storage
    .from(BUCKET)
    .getPublicUrl(item.file_path);

  if (data?.publicUrl) {
    window.open(data.publicUrl, "_blank", "noopener");
  }
}

// حذف الملف من قاعدة البيانات والمخزن
async function deleteResource(id) {
  const item = resources.find((resource) => String(resource.id) === String(id));
  if (!item) return;

  const confirmed = confirm(
    `هل أنت متأكد من حذف الملف "${item.title}" نهائياً؟`
  );

  if (!confirmed) return;

  try {
    const { error: storageError } = await supabaseClient
      .storage
      .from(BUCKET)
      .remove([item.file_path]);

    if (storageError) throw storageError;

    const { error: databaseError } = await supabaseClient
      .from(TABLE)
      .delete()
      .eq("id", item.id);

    if (databaseError) throw databaseError;

    alert("تم حذف الملف بنجاح.");
    await loadResources();

  } catch (error) {
    console.error(error);
    alert("تعذر حذف الملف: " + error.message);
  }
}

// رسائل الحالة
function showMessage(text, isError) {
  const message = $("formMessage");
  if (!message) {
    alert(text);
    return;
  }

  message.textContent = text;
  message.style.color = isError ? "#dc3545" : "#198754";
}

// حماية النصوص المعروضة
function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

// إتاحة الوظائف للأزرار
window.openResource = openResource;
window.deleteResource = deleteResource;

