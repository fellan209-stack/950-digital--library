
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
    $("viewerClose").addEventListener("click", closeViewer);
  }

  if ($("resourceGrid")) {
    $("resourceGrid").addEventListener("click", handleResourceActions);
  }

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".resource-menu")) {
      document.querySelectorAll(".resource-dropdown").forEach((menu) => {
        menu.style.display = "none";
      });
    }
  });
}

// إغلاق عارض المجسم
function closeViewer() {
  if ($("viewerModal")) {
    $("viewerModal").style.display = "none";
  }
}

// استخراج امتداد الملف
function getFileExtension(file) {
  const fileName = (file.name || "").trim().toLowerCase();
  const match = fileName.match(/\.(stl|pdf)$/i);

  if (match) return match[1].toLowerCase();

  const mime = (file.type || "").toLowerCase();

  if (
    mime === "model/stl" ||
    mime === "application/sla" ||
    mime === "application/vnd.ms-pki.stl"
  ) {
    return "stl";
  }

  if (mime === "application/pdf") {
    return "pdf";
  }

  return "";
}

// تحميل الملفات
async function loadResources() {
  const grid = $("resourceGrid");

  if (grid) {
    grid.innerHTML = "<p>جاري تحميل الملفات...</p>";
  }

  const { data, error } = await supabaseClient
    .from(TABLE)
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error(error);

    if (grid) {
      grid.innerHTML =
        "<p>تعذر تحميل الملفات: " +
        escapeHTML(error.message) +
        "</p>";
    }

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

  grid.innerHTML = filtered.map((item) => {
    const id = escapeHTML(item.id);

    return `
      <div class="resource-card">

        <h3>${escapeHTML(item.title || "بدون عنوان")}</h3>

        <p>المؤلف: ${escapeHTML(item.author || "غير محدد")}</p>

        <p>التصنيف: ${escapeHTML(item.category || "عام")}</p>

        <p>${escapeHTML(item.description || "")}</p>

        <div class="resource-actions">

          <button type="button"
            data-action="open"
            data-id="${id}">
            عرض الملف
          </button>

          <div class="resource-menu"
            style="position:relative;display:inline-block;">

            <button type="button"
              data-action="toggle-menu"
              data-id="${id}"
              aria-label="خيارات الملف"
              style="font-size:22px;min-width:40px;">
              ⋮
            </button>

            <div class="resource-dropdown"
              style="
                display:none;
                position:absolute;
                left:0;
                top:100%;
                min-width:130px;
                background:white;
                border:1px solid #ddd;
                border-radius:8px;
                box-shadow:0 4px 12px rgba(0,0,0,.15);
                z-index:100;
                overflow:hidden;
              ">

              <button type="button"
                data-action="download"
                data-id="${id}"
                style="
                  display:block;
                  width:100%;
                  padding:10px;
                  border:0;
                  background:white;
                  text-align:right;
                ">
                تنزيل الملف
              </button>

              <button type="button"
                data-action="delete"
                data-id="${id}"
                style="
                  display:block;
                  width:100%;
                  padding:10px;
                  border:0;
                  background:white;
                  color:#dc3545;
                  text-align:right;
                ">
                حذف الملف
              </button>

            </div>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

// التحكم بأزرار الملفات
function handleResourceActions(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const id = button.dataset.id;
  const action = button.dataset.action;

  if (action === "toggle-menu") {
    const dropdown = button.parentElement.querySelector(
      ".resource-dropdown"
    );

    document.querySelectorAll(".resource-dropdown").forEach((menu) => {
      if (menu !== dropdown) {
        menu.style.display = "none";
      }
    });

    dropdown.style.display =
      dropdown.style.display === "block" ? "none" : "block";

    event.stopPropagation();
    return;
  }

  if (action === "open") {
    openResource(id);
  }

  if (action === "download") {
    downloadResource(id);
  }

  if (action === "delete") {
    deleteResource(id);
  }
}

// إضافة ملف جديد
async function uploadResource(event) {
  event.preventDefault();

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

  // التعرف على نوع الملف
  const extension = getFileExtension(file);

  if (!["stl", "pdf"].includes(extension)) {
    showMessage(
      "الملف غير معروف. اختر ملفاً بامتداد .STL أو .PDF",
      true
    );
    console.log("File name:", file.name);
    console.log("File type:", file.type);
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
        upsert: false,
        contentType: extension === "stl"
          ? "model/stl"
          : "application/pdf"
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
      await supabaseClient
        .storage
        .from(BUCKET)
        .remove([filePath]);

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

// عرض STL داخل المكتبة وفتح PDF
async function openResource(id) {
  const item = resources.find(
    (resource) => String(resource.id) === String(id)
  );

  if (!item) return;

  const { data, error } = supabaseClient.storage
    .from(BUCKET)
    .getPublicUrl(item.file_path);

  if (error || !data?.publicUrl) {
    alert("تعذر الحصول على رابط الملف.");
    return;
  }

  const extension = item.file_path
    .split(".")
    .pop()
    .toLowerCase();

  if (extension === "stl") {
    const modal = $("viewerModal");
    const canvas = $("stlCanvas");

    if (!modal || !canvas) {
      alert("لم يتم العثور على نافذة عرض STL أو مساحة المجسم.");
      return;
    }

    modal.style.display = "flex";

    requestAnimationFrame(() => {
      if (typeof window.showSTL === "function") {
        window.showSTL(data.publicUrl, "stlCanvas");
      } else {
        alert("عارض STL غير محمّل. تحقق من ملف stl-viewer.js.");
      }
    });

  } else if (extension === "pdf") {
    window.open(data.publicUrl, "_blank", "noopener");
  }
}

// تنزيل الملف
async function downloadResource(id) {
  const item = resources.find(
    (resource) => String(resource.id) === String(id)
  );

  if (!item) return;

  try {
    const { data } = supabaseClient.storage
      .from(BUCKET)
      .getPublicUrl(item.file_path);

    if (!data?.publicUrl) {
      throw new Error("تعذر الحصول على رابط الملف.");
    }

    const response = await fetch(data.publicUrl);

    if (!response.ok) {
      throw new Error("تعذر تنزيل الملف.");
    }

    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = blobUrl;
    link.download = item.file_path.split("/").pop() || item.title;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);

  } catch (error) {
    console.error(error);
    alert("فشل تنزيل الملف: " + error.message);
  }
}

// حذف الملف
async function deleteResource(id) {
  const item = resources.find(
    (resource) => String(resource.id) === String(id)
  );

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

// إتاحة الوظائف
window.openResource = openResource;
window.downloadResource = downloadResource;
window.deleteResource = deleteResource;
