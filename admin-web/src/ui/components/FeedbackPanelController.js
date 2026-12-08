import { BaseComponent } from '../../core/BaseComponent.js';
import { FEEDBACK_STATUS, FEEDBACK_STATUS_LABELS } from '../../domain/models/Feedback.js';
import { createElement, renderFilterChips } from '../../utils/dom.js';

const AUTO_REFRESH_INTERVAL_MS = 15_000;

/**
 * FeedbackPanelController — Hiển thị góp ý từ Google Sheets,
 * tô xanh lá khi đánh dấu đã đọc, xóa hàng trực tiếp và tự động tải lại định kỳ.
 */
export class FeedbackPanelController extends BaseComponent {
  /**
   * @param {HTMLElement} panelElement
   * @param {object} deps
   * @param {import('../../domain/services/AdminFeedbackService.js').AdminFeedbackService} deps.feedbackService
   * @param {import('./ModalController.js').ModalController} deps.modal
   * @param {import('./ToastController.js').ToastController} deps.toast
   * @param {import('../../core/EventBus.js').EventBus} deps.eventBus
   */
  constructor(panelElement, { feedbackService, modal, toast, eventBus }) {
    super(panelElement);
    this.feedbackService = feedbackService;
    this.modal = modal;
    this.toast = toast;

    this.activeStatus = 'all';
    this.searchQuery = '';
    this.isLoading = false;
    this.syncError = '';
    /** @type {Set<string>} */
    this.busyIds = new Set();

    this.refreshBtn = this.$('[data-feedback-refresh]');
    this.filtersEl = this.$('[data-feedback-filters]');
    this.searchInput = this.$('[data-feedback-search]');
    this.noticeEl = this.$('[data-feedback-notice]');
    this.containerEl = this.$('[data-feedback-container]');

    if (this.refreshBtn) {
      this.listen(this.refreshBtn, 'click', () => this.refreshFromSheet({ announce: true }));
    }

    this.listen(this.filtersEl, 'click', event => {
      const chip = event.target.closest('[data-filter-value]');
      if (!chip) return;
      this.activeStatus = chip.dataset.filterValue;
      this.render();
    });

    this.listen(this.searchInput, 'input', () => {
      this.searchQuery = this.searchInput.value;
      this.#renderCards();
    });

    this.listen(this.containerEl, 'click', event => {
      const toggleBtn = event.target.closest('[data-feedback-toggle]');
      if (toggleBtn) {
        this.#handleToggleRead(toggleBtn.dataset.feedbackToggle);
        return;
      }

      const deleteBtn = event.target.closest('[data-feedback-delete]');
      if (deleteBtn) {
        this.#openDeleteModal(deleteBtn.dataset.feedbackDelete);
      }
    });

    this.registerCleanup(eventBus.on('feedback:changed', () => this.render()));
    this.registerCleanup(
      eventBus.on('navigation:changed', ({ sectionKey }) => {
        if (sectionKey === 'feedback') {
          this.refreshFromSheet({ silent: true });
        }
      })
    );

    this.listen(document, 'visibilitychange', () => {
      if (!document.hidden && this.#canAutoRefresh()) {
        this.refreshFromSheet({ silent: true });
      }
    });

    const autoRefreshTimer = window.setInterval(() => {
      if (this.#canAutoRefresh()) {
        this.refreshFromSheet({ silent: true });
      }
    }, AUTO_REFRESH_INTERVAL_MS);
    this.registerCleanup(() => window.clearInterval(autoRefreshTimer));

    this.render();
    this.refreshFromSheet();
  }

  #canAutoRefresh() {
    return (
      !this.root.hidden &&
      !document.hidden &&
      !this.isLoading &&
      this.busyIds.size === 0 &&
      !this.modal.dialog.open
    );
  }

  async refreshFromSheet({ announce = false, silent = false } = {}) {
    if (this.isLoading || this.busyIds.size > 0) return;
    this.isLoading = true;
    if (!silent) {
      this.syncError = '';
      this.#updateHeaderControls();
      if (this.feedbackService.getStatusCounts().all === 0) {
        this.#renderCards();
      }
    }

    const result = await this.feedbackService.syncFromSheet();
    this.isLoading = false;

    if (!result.ok) {
      this.syncError = result.errorMessage;
      this.#renderNotice();
      if (announce) {
        this.toast.show('Không tải được góp ý từ Google Sheets');
      }
    } else {
      const hadError = Boolean(this.syncError);
      this.syncError = '';
      if (hadError) {
        this.#renderNotice();
      }
      if (announce) {
        this.toast.show(
          result.changed
            ? 'Đã cập nhật góp ý từ Google Sheets'
            : 'Danh sách góp ý đã là bản mới nhất'
        );
      }
    }

    if (!silent) {
      this.#updateHeaderControls();
      if (!result.changed) {
        this.#renderCards();
      }
    }
  }

  render() {
    const counts = this.feedbackService.getStatusCounts();
    renderFilterChips(
      this.filtersEl,
      [
        { value: 'all', label: `Tất cả (${counts.all})` },
        {
          value: FEEDBACK_STATUS.UNREAD,
          label: `${FEEDBACK_STATUS_LABELS[FEEDBACK_STATUS.UNREAD]} (${counts[FEEDBACK_STATUS.UNREAD]})`,
        },
        {
          value: FEEDBACK_STATUS.READ,
          label: `${FEEDBACK_STATUS_LABELS[FEEDBACK_STATUS.READ]} (${counts[FEEDBACK_STATUS.READ]})`,
        },
      ],
      this.activeStatus
    );
    this.#renderNotice();
    this.#renderCards();
  }

  #updateHeaderControls() {
    if (!this.refreshBtn) return;
    this.refreshBtn.disabled = this.isLoading;
    this.refreshBtn.textContent = this.isLoading ? 'Đang tải...' : 'Tải lại';
  }

  #renderNotice() {
    if (!this.noticeEl) return;
    if (!this.syncError) {
      this.noticeEl.hidden = true;
      this.noticeEl.textContent = '';
      return;
    }
    this.noticeEl.hidden = false;
    this.noticeEl.textContent = this.syncError;
  }

  #renderCards() {
    const items = this.feedbackService.listFeedback({
      status: this.activeStatus,
      query: this.searchQuery,
    });

    if (items.length === 0) {
      const emptyText = this.isLoading
        ? 'Đang tải góp ý từ Google Sheets...'
        : 'Chưa có góp ý nào khớp với bộ lọc hiện tại.';
      this.containerEl.replaceChildren(
        createElement('p', {
          className: 'empty-state',
          text: emptyText,
        })
      );
      return;
    }

    const cards = items.map(item => {
      const isBusy = this.busyIds.has(item.id);
      return createElement(
        'article',
        {
          className: `feedback-card ${item.isRead ? 'feedback-card--read' : 'feedback-card--unread'}`,
        },
        [
          createElement('div', { className: 'feedback-card__head' }, [
            createElement('div', {}, [
              createElement('h2', { className: 'feedback-card__sender', text: item.fullName }),
              createElement('p', {
                className: 'feedback-card__meta',
                text: [item.email || 'Không có email', item.formattedDate].join(' · '),
              }),
            ]),
            createElement('span', {
              className: item.isRead ? 'badge badge--green' : 'badge badge--delivered',
              text: item.statusLabel,
            }),
          ]),
          createElement('p', { className: 'feedback-card__message', text: item.message }),
          createElement('div', { className: 'feedback-card__actions' }, [
            createElement('button', {
              className: 'button button--secondary button--compact',
              text: item.isRead ? 'Đánh dấu chưa đọc' : 'Đánh dấu đã đọc',
              attrs: { type: 'button', disabled: isBusy },
              dataset: { feedbackToggle: item.id },
            }),
            createElement('button', {
              className: 'button button--ghost-danger button--compact',
              text: 'Xóa',
              attrs: { type: 'button', disabled: isBusy },
              dataset: { feedbackDelete: item.id },
            }),
          ]),
        ]
      );
    });

    this.containerEl.replaceChildren(...cards);
  }

  async #handleToggleRead(feedbackId) {
    if (this.busyIds.has(feedbackId)) return;
    this.busyIds.add(feedbackId);
    this.#renderCards();

    try {
      const result = await this.feedbackService.toggleReadStatus(feedbackId);
      if (!result.ok) {
        this.toast.show(result.errorMessage);
        return;
      }

      this.toast.show(
        result.nextStatus === FEEDBACK_STATUS.READ
          ? 'Đã tô màu xanh lá đánh dấu đã đọc trên Google Sheets'
          : 'Đã bỏ đánh dấu đã đọc trên Google Sheets'
      );
    } finally {
      // Xóa trạng thái bận sau khi eventBus đã xử lý xong để mở khóa nút bấm
      this.busyIds.delete(feedbackId);
      this.#renderCards();
    }
  }

  #openDeleteModal(feedbackId) {
    const item = this.feedbackService.listFeedback().find(entry => entry.id === feedbackId);
    if (!item || this.busyIds.has(feedbackId)) return;

    const cancelBtn = createElement('button', {
      className: 'button button--secondary',
      text: 'Giữ lại',
      attrs: { type: 'button' },
    });
    const confirmBtn = createElement('button', {
      className: 'button',
      text: 'Xóa khỏi Google Sheets',
      attrs: { type: 'button' },
    });

    cancelBtn.addEventListener('click', () => this.modal.close());
    confirmBtn.addEventListener('click', async () => {
      confirmBtn.disabled = true;
      cancelBtn.disabled = true;
      this.busyIds.add(feedbackId);

      try {
        const result = await this.feedbackService.deleteFeedback(feedbackId);
        this.modal.close();

        if (!result.ok) {
          this.toast.show(result.errorMessage);
          return;
        }
        this.toast.show('Đã xóa góp ý và đẩy các dòng sau lên trong Google Sheets');
      } finally {
        this.busyIds.delete(feedbackId);
        this.#renderCards();
      }
    });

    this.modal.openWith('Xác nhận xóa góp ý', [
      createElement('p', {
        text: `Xóa góp ý của "${item.fullName}" khỏi sheet Feedback?`,
      }),
      createElement('div', { className: 'admin-form__actions' }, [cancelBtn, confirmBtn]),
    ]);
  }
}
