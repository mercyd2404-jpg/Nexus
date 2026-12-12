/**
 * Reusable UI Helpers: Modals, Toasts, Escaping
 */
const UI = (() => {
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3500);
  }

  function openModal(title, bodyHtml, footerHtml = '') {
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = bodyHtml;
    document.getElementById('modalFooter').innerHTML = footerHtml;
    const backdrop = document.getElementById('modalBackdrop');
    backdrop.classList.add('open');
    backdrop.setAttribute('aria-hidden', 'false');
  }

  function closeModal() {
    const backdrop = document.getElementById('modalBackdrop');
    const modal = backdrop ? backdrop.querySelector('.modal') : null;
    if (modal) modal.classList.remove('modal-auth-split');
    backdrop.classList.remove('open');
    backdrop.setAttribute('aria-hidden', 'true');
  }

  function confirmDialog(title, message, onConfirm) {
    openModal(
      title,
      `<p>${escapeHtml(message)}</p>`,
      `<button class="btn btn-outline" id="confirmCancelBtn">Cancel</button>
       <button class="btn btn-danger" id="confirmOkBtn">Confirm Delete</button>`
    );
    document.getElementById('confirmCancelBtn').onclick = closeModal;
    document.getElementById('confirmOkBtn').onclick = () => {
      closeModal();
      onConfirm();
    };
  }

  return { escapeHtml, toast, openModal, closeModal, confirmDialog };
})();
window.UI = UI;
