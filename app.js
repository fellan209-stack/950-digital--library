
const CONFIG = window.LIBRARY_CONFIG;

const supabaseClient = window.supabase.createClient(
  CONFIG.supabaseUrl,
  CONFIG.supabaseAnonKey
);

const BUCKET = "library-files";
const TABLE = "resources";

const $ = (id) => document.getElementById(id);

let resources = [];
let activeCategory = "all";
let currentResource = null;

document.addEventListener("DOMContentLoaded", () => {
  setupInterface();
  loadResources();
});

function setupInterface() {
  if ($("loginForm")) $("loginForm").style.display = "none";
  if ($("adminPanel")) $("adminPanel").style.display = "block";

  $("adminOpen")?.addEventListener("click", () => {
    $("adminModal").style.display = "flex";
  });

  $("adminClose")?.addEventListener("click", () => {
    $("adminModal").style.display = "none";
  });

  $("uploadForm")?.addEventListener("submit", uploadResource);

  $("searchInput")?.addEventListener("input", renderResources);

  $("viewerClose")?.addEventListener("click", closeViewer);

  $("resourceGrid")?.addEventListener("click", handleResourceActions);

  $("categories")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-category]");
    if (!button) return;

    activeCategory = button.dataset.category;

    document.querySelectorAll(".filter-button").forEach((item) => {
      item.classList.toggle("active", item === button);
    });

    renderResources();
  });

  // تعديل معلومات القطعة
  $("editResourceBtn")?.addEventListener("click", openEditForm);

  // إلغاء التعديل
  $("cancelEdit")?.addEventListener("click", cancelEditForm);

  // حفظ التعديلات
  $("editResourceForm")?.addEventListener(
    "submit",
    saveResourceChanges
  );

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".resource-menu")) {
      document.querySelectorAll(".resource-dropdown").forEach((menu) => {
        menu.style.display = "none";
      });
    }
  });
}

// =====================================
// CLOSE VIEWER
// =====================================

function closeViewer() {
  $("viewerModal").style.display = "none";

  $("editResourceForm").style.display = "none";

  currentResource = null;
}

// =====================================
// FILE EXTENSION
// =====================================

function getFileExtension(file) {
  const name = (file.name || "").toLowerCase();
  const match = name.match(/\.(stl|pdf)$/);

  if (match) return match[1];

  const mime = (file.type || "").toLowerCase();

  if ([
    "model/stl",
    "application/sla",
    "application/vnd.ms-pki.stl"
  ].includes(mime)) return "stl";

  if ([
    "application/pdf",
    "application/x-pdf",
    "application/acrobat",
    "applications/vnd.pdf",
    "text/pdf"
  ].includes(mime)) return "pdf";

  return "";
}

// =====================================
// PUBLIC URL
// =====================================

function getPublicUrl(path) {
  return supabaseClient.storage
    .from(BUCKET)
    .getPublicUrl(path).data?.publicUrl || "";
}

// =====================================
// LOAD RESOURCES
// =====================================

async function loadResources() {
  const grid = $("resourceGrid");

  grid.innerHTML = `
    <div class="loading-message">
      جاري تحميل محتويات المكتبة...
    </div>
  `;

  const { data, error } = await supabaseClient
    .from(TABLE)
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error(error);

    grid.innerHTML = `
      <p class="empty-message">
        تعذر تحميل الملفات: ${escapeHTML(error.message)}
      </p>
    `;

    return;
  }

  resources = data || [];

  renderResources();
}

// =====================================
// RENDER RESOURCES
// =====================================

function renderResources() {
  const grid = $("resourceGrid");
  if (!grid) return;

  const search = ($("searchInput")?.value || "")
    .trim()
    .toLowerCase();

  const filtered = resources.filter((item) => {
    const extension = getExtensionFromPath(item.file_path);

    const matchesSearch = [
      item.title,
      item.author,
      item.category,
      item.description
    ].join(" ").toLowerCase().includes(search);

    const matchesCategory =
      activeCategory === "all" ||
      (activeCategory === "stl" && extension === "stl") ||
      item.category === activeCategory;

    return matchesSearch && matchesCategory;
  });

  if (!filtered.length) {
    grid.innerHTML = `
      <div class="empty-message">
        <span>📂</span>
        <h3>لا توجد ملفات حالياً</h3>
        <p>جرّب تغيير البحث أو التصنيف.</p>
      </div>
    `;

    return;
  }

  grid.innerHTML = filtered.map((item) => {
    const id = escapeHTML(item.id);
    const extension = getExtensionFromPath(item.file_path);
    const isSTL = extension === "stl";
    const url = getPublicUrl(item.file_path);

    return `
      <article class="resource-card">

        <div class="resource-preview ${isSTL ? "stl-preview" : "pdf-preview"}"
             ${isSTL ? `data-stl-preview="${id}" data-url="${escapeHTML(url)}"` : ""}>

          ${
            isSTL
              ? `
                <div class="preview-loading">
                  <span>3D</span>
                  <small>جاري تجهيز المجسم...</small>
                </div>
                <span class="preview-type">3D MODEL</span>
              `
              : `
                <div class="pdf-icon">
                  <span>PDF</span>
                  <small>مستند علمي</small>
                </div>
              `
          }

        </div>

        <div class="resource-card-body">

          <div class="resource-card-top">

            <span class="file-badge ${isSTL ? "badge-stl" : "badge-pdf"}">
              ${isSTL ? "STL • 3D" : "PDF"}
            </span>

            <div class="resource-menu">

              <button type="button"
                class="menu-trigger"
                data-action="toggle-menu"
                data-id="${id}"
                aria-label="خيارات الملف">⋮</button>

              <div class="resource-dropdown">

                <button type="button"
                  data-action="download"
                  data-id="${id}">
                  تنزيل الملف
                </button>

                <button type="button"
                  class="delete-action"
                  data-action="delete"
                  data-id="${id}">
                  حذف الملف
                </button>

              </div>

            </div>

          </div>

          <h3>${escapeHTML(item.title || "بدون عنوان")}</h3>

          <p class="resource-author">
            المؤلف: ${escapeHTML(item.author || "غير محدد")}
          </p>

          <p class="resource-description">
            ${escapeHTML(item.description || "لا يوجد وصف للملف")}
          </p>

          <div class="resource-card-footer">

            <span class="resource-category">
              ${escapeHTML(categoryName(item.category))}
            </span>

            <button type="button"
              class="open-resource-button"
              data-action="open"
              data-id="${id}">
              ${isSTL ? "استعراض المجسم ←" : "فتح الملف ←"}
            </button>

          </div>

        </div>

      </article>
    `;
  }).join("");

  initializeCardPreviews();
}

// =====================================
// CARD PREVIEWS
// =====================================

function initializeCardPreviews() {
  const run = () => {
    if (typeof window.renderSTLPreviews === "function") {
      window.renderSTLPreviews();
    }
  };

  if (typeof window.renderSTLPreviews === "function") {
    run();
  } else {
    window.addEventListener("stl-viewer-ready", run, { once: true });
  }
}

// =====================================
// EXTENSION FROM PATH
// =====================================

function getExtensionFromPath(path) {
  return String(path || "").split(".").pop().toLowerCase();
}

// =====================================
// CATEGORY NAME
// =====================================

function categoryName(category) {
  const names = {
    stl: "نموذج ثلاثي الأبعاد",
    books: "كتاب",
    research: "بحث علمي",
    design: "التصميم الميكانيكي",
    manufacturing: "التصنيع"
  };

  return names[category] || category || "عام";
}

// =====================================
// RESOURCE ACTIONS
// =====================================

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
      if (menu !== dropdown) menu.style.display = "none";
    });

    dropdown.style.display =
      dropdown.style.display === "block" ? "none" : "block";

    event.stopPropagation();
    return;
  }

  if (action === "open") openResource(id);
  if (action === "download") downloadResource(id);
  if (action === "delete") deleteResource(id);
}

// =====================================
// UPLOAD RESOURCE
// =====================================

async function uploadResource(event) {
  event.preventDefault();

  const submitButton = $("uploadForm").querySelector('[type="submit"]');

  const title = $("docTitle").value.trim();
  const author = $("docAuthor").value.trim();
  const category = $("docCategory").value;
  const description = $("docDescription").value.trim();
  const file = $("docFile").files[0];

  if (!title || !file) {
    showMessage("أدخل عنوان الملف واختر ملفاً.", true);
    return;
  }

  let extension = getFileExtension(file);

  if (file.size > 50 * 1024 * 1024) {
    showMessage("حجم الملف أكبر من 50 MB.", true);
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "جاري الرفع...";

  try {
    const fileBuffer = await file.arrayBuffer();

    if (!extension) {
      const header = new TextDecoder().decode(
        new Uint8Array(fileBuffer.slice(0, 5))
      );

      if (header.startsWith("%PDF-")) {
        extension = "pdf";
      }
    }

    if (!["stl", "pdf"].includes(extension)) {
      throw new Error("الملف ليس PDF أو STL صالحاً.");
    }

    const contentType = extension === "stl"
      ? "model/stl"
      : "application/pdf";

    const uploadBlob = new Blob([fileBuffer], {
      type: contentType
    });

    const originalName = file.name || `upload.${extension}`;

    let safeName = originalName.replace(
      /[^a-zA-Z0-9._-]/g,
      "_"
    );

    if (!safeName.toLowerCase().endsWith("." + extension)) {
      safeName += "." + extension;
    }

    const filePath = `${Date.now()}_${safeName}`;

    const { error: uploadError } = await supabaseClient
      .storage.from(BUCKET)
      .upload(filePath, uploadBlob, {
        cacheControl: "3600",
        upsert: false,
        contentType: contentType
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

    showMessage("تم رفع الملف بنجاح.", false);

    $("uploadForm").reset();

    await loadResources();

  } catch (error) {
    console.error("Upload error:", error);

    showMessage(
      "فشل الرفع: " + (error.message || "خطأ غير معروف"),
      true
    );

  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "رفع الملف إلى المكتبة";
  }
}

// =====================================
// OPEN RESOURCE
// =====================================

async function openResource(id) {
  const item = resources.find(
    resource => String(resource.id) === String(id)
  );

  if (!item) return;

  const url = getPublicUrl(item.file_path);

  if (!url) {
    alert("تعذر الحصول على رابط الملف.");
    return;
  }

  const extension = getExtensionFromPath(item.file_path);

  if (extension === "stl") {

    currentResource = item;

    $("viewerTitle").textContent =
      item.title || "عرض المجسم";

    displayResourceDetails(item);

    $("editResourceForm").style.display = "none";

    $("viewerDownload").href = url;

    $("viewerDownload").download =
      item.file_path.split("/").pop() || item.title;

    $("viewerModal").style.display = "flex";

    requestAnimationFrame(() => {
      if (typeof window.showSTL === "function") {
        window.showSTL(url, "stlCanvas");
      } else {
        alert("عارض STL غير محمّل.");
      }
    });

  } else if (extension === "pdf") {

    window.open(url, "_blank", "noopener");

  }
}

// =====================================
// DISPLAY RESOURCE INFORMATION
// =====================================

function displayResourceDetails(item) {
  $("detailTitle").textContent =
    item.title || "غير محدد";

  $("detailAuthor").textContent =
    item.author || "غير محدد";

  $("detailCategory").textContent =
    categoryName(item.category);

  $("detailDescription").textContent =
    item.description || "لا يوجد وصف لهذه القطعة حالياً.";
}

// =====================================
// OPEN EDIT FORM
// =====================================

function openEditForm() {
  if (!currentResource) return;

  $("editTitle").value =
    currentResource.title || "";

  $("editAuthor").value =
    currentResource.author || "";

  $("editCategory").value =
    currentResource.category || "stl";

  $("editDescription").value =
    currentResource.description || "";

  $("editMessage").textContent = "";

  $("editResourceForm").style.display = "block";
}

// =====================================
// CANCEL EDIT
// =====================================

function cancelEditForm() {
  $("editResourceForm").style.display = "none";

  $("editMessage").textContent = "";
}

// =====================================
// SAVE RESOURCE CHANGES
// =====================================

async function saveResourceChanges(event) {
  event.preventDefault();

  if (!currentResource) return;

  const submitButton = $("editResourceForm")
    .querySelector('[type="submit"]');

  const title = $("editTitle").value.trim();
  const author = $("editAuthor").value.trim();
  const category = $("editCategory").value;
  const description = $("editDescription").value.trim();

  if (!title) {
    $("editMessage").textContent =
      "يرجى إدخال اسم القطعة.";

    $("editMessage").style.color = "#dc3545";
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "جاري الحفظ...";

  $("editMessage").textContent = "";

  try {

    const { data, error } = await supabaseClient
      .from(TABLE)
      .update({
        title: title,
        author: author,
        category: category,
        description: description
      })
      .eq("id", currentResource.id)
      .select()
      .single();

    if (error) throw error;

    currentResource = data;

    const index = resources.findIndex(
      item => String(item.id) === String(data.id)
    );

    if (index !== -1) {
      resources[index] = data;
    }

    displayResourceDetails(data);

    $("viewerTitle").textContent =
      data.title || "عرض المجسم";

    $("editResourceForm").style.display = "none";

    renderResources();

    alert("تم حفظ معلومات القطعة بنجاح.");

  } catch (error) {

    console.error("Update error:", error);

    $("editMessage").textContent =
      "فشل الحفظ: " + error.message;

    $("editMessage").style.color = "#dc3545";

  } finally {

    submitButton.disabled = false;
    submitButton.textContent = "💾 حفظ التعديلات";

  }
}

// =====================================
// DOWNLOAD RESOURCE
// =====================================

async function downloadResource(id) {
  const item = resources.find(
    resource => String(resource.id) === String(id)
  );

  if (!item) return;

  try {
    const url = getPublicUrl(item.file_path);

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error("تعذر تنزيل الملف.");
    }

    const blob = await response.blob();

    const blobUrl = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = blobUrl;

    link.download =
      item.file_path.split("/").pop() || item.title;

    document.body.appendChild(link);

    link.click();

    link.remove();

    setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);

  } catch (error) {

    console.error(error);

    alert("فشل تنزيل الملف: " + error.message);

  }
}

// =====================================
// DELETE RESOURCE
// =====================================

async function deleteResource(id) {
  const item = resources.find(
    resource => String(resource.id) === String(id)
  );

  if (!item) return;

  if (!confirm(`هل تريد حذف "${item.title}" نهائياً؟`)) {
    return;
  }

  try {

    const { error: storageError } = await supabaseClient
      .storage.from(BUCKET)
      .remove([item.file_path]);

    if (storageError) throw storageError;

    const { error: databaseError } = await supabaseClient
      .from(TABLE)
      .delete()
      .eq("id", item.id);

    if (databaseError) throw databaseError;

    alert("تم حذف الملف بنجاح.");

    if (
      currentResource &&
      String(currentResource.id) === String(item.id)
    ) {
      closeViewer();
    }

    await loadResources();

  } catch (error) {

    console.error(error);

    alert("تعذر حذف الملف: " + error.message);

  }
}

// =====================================
// SHOW MESSAGE
// =====================================

function showMessage(text, isError) {
  const message = $("formMessage");

  if (!message) return alert(text);

  message.textContent = text;

  message.style.color =
    isError ? "#dc3545" : "#198754";
}

// =====================================
// HTML ESCAPE
// =====================================

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

// =====================================
// GLOBAL FUNCTIONS
// =====================================

window.openResource = openResource;
window.downloadResource = downloadResource;
window.deleteResource = deleteResource;
window.displayResourceDetails = displayResourceDetails;

