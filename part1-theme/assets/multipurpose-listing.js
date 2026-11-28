/**
 * Multi-instance safe, zero-dependency vanilla JS controller for Multipurpose Listing.
 * Uses a Custom Element (<multipurpose-listing>) so each section instance manages
 * its own DOM subtree without global selectors or duplicate event listeners.
 */
if (!customElements.get('multipurpose-listing')) {
  class MultipurposeListing extends HTMLElement {
    connectedCallback() {
      if (this._initialized) return;
      this._initialized = true;

      this.track = this.querySelector('[data-mpl-track]');
      this.prevBtn = this.querySelector('[data-mpl-prev]');
      this.nextBtn = this.querySelector('[data-mpl-next]');
      this.sliderEnabled = this.dataset.sliderEnabled !== 'false';

      if (!this.track || !this.sliderEnabled) {
        this._syncControls();
        return;
      }

      this._onPrev = () => this.scrollByStep(-1);
      this._onNext = () => this.scrollByStep(1);
      this._onScroll = () => this._scheduleSync();
      this._onKeyDown = (event) => this._handleKeyDown(event);

      this.prevBtn?.addEventListener('click', this._onPrev);
      this.nextBtn?.addEventListener('click', this._onNext);
      this.track.addEventListener('scroll', this._onScroll, { passive: true });
      this.track.addEventListener('keydown', this._onKeyDown);

      if ('ResizeObserver' in window) {
        this._resizeObserver = new ResizeObserver(() => this._scheduleSync());
        this._resizeObserver.observe(this.track);
      } else {
        this._onResize = () => this._scheduleSync();
        window.addEventListener('resize', this._onResize);
      }

      this._syncControls();
    }

    disconnectedCallback() {
      this.prevBtn?.removeEventListener('click', this._onPrev);
      this.nextBtn?.removeEventListener('click', this._onNext);
      this.track?.removeEventListener('scroll', this._onScroll);
      this.track?.removeEventListener('keydown', this._onKeyDown);
      this._resizeObserver?.disconnect();
      if (this._onResize) window.removeEventListener('resize', this._onResize);
      if (this._rafId) cancelAnimationFrame(this._rafId);
      this._initialized = false;
    }

    getStepSize() {
      const firstSlide = this.track?.querySelector('[data-mpl-slide]');
      if (!firstSlide) return this.track?.clientWidth * 0.8 || 300;
      const styles = getComputedStyle(this.track);
      const gap = parseFloat(styles.columnGap || styles.gap || '16') || 16;
      return firstSlide.getBoundingClientRect().width + gap;
    }

    scrollByStep(direction) {
      if (!this.track) return;
      const step = this.getStepSize();
      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.track.scrollBy({
        left: direction * step,
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      });
    }

    _handleKeyDown(event) {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        this.scrollByStep(1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        this.scrollByStep(-1);
      } else if (event.key === 'Home') {
        event.preventDefault();
        this.track.scrollTo({ left: 0, behavior: 'smooth' });
      } else if (event.key === 'End') {
        event.preventDefault();
        this.track.scrollTo({ left: this.track.scrollWidth, behavior: 'smooth' });
      }
    }

    _scheduleSync() {
      if (this._rafId) cancelAnimationFrame(this._rafId);
      this._rafId = requestAnimationFrame(() => this._syncControls());
    }

    _syncControls() {
      if (!this.track || (!this.prevBtn && !this.nextBtn)) return;

      if (!this.sliderEnabled) {
        if (this.prevBtn) this.prevBtn.disabled = true;
        if (this.nextBtn) this.nextBtn.disabled = true;
        return;
      }

      const tolerance = 4;
      const maxScroll = Math.max(0, this.track.scrollWidth - this.track.clientWidth);
      const atStart = this.track.scrollLeft <= tolerance;
      const atEnd = maxScroll <= tolerance || this.track.scrollLeft >= maxScroll - tolerance;

      if (this.prevBtn) {
        this.prevBtn.disabled = atStart;
        this.prevBtn.setAttribute('aria-disabled', String(atStart));
      }
      if (this.nextBtn) {
        this.nextBtn.disabled = atEnd;
        this.nextBtn.setAttribute('aria-disabled', String(atEnd));
      }
    }
  }

  customElements.define('multipurpose-listing', MultipurposeListing);
}
