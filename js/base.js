(function () {
  function toggleSidebar(button) {
    var sidebar = document.getElementById('sidebar');
    if (!sidebar || !button) return;
    var isOpen = sidebar.classList.toggle('active');
    button.classList.toggle('open', isOpen);
    if (button.hasAttribute('aria-expanded')) {
      button.setAttribute('aria-expanded', String(isOpen));
    }
    if (button.hasAttribute('aria-label')) {
      button.setAttribute('aria-label', isOpen ? 'Close navigation' : 'Open navigation');
    }
  }

  window.toggleSidebar = toggleSidebar;

  async function updatePublicContact() {
    const sections = document.querySelectorAll('.branding-header, .branding-header-large, .zk-footer-contact');
    const defaultEmail = 'president@tczk.org';
    document.querySelectorAll('.branding-header').forEach(header => {
      if (header.querySelector('a[href^="mailto:"]')) return;
      const link = document.createElement('a');
      const icon = document.createElement('img');
      icon.src = '/assets/icons/MAIL-W.svg';
      icon.alt = '';
      link.href = 'mailto:' + defaultEmail;
      link.append(icon);
      header.append(link);
    });
    function updateEmail(email) {
      sections.forEach(section => section.querySelectorAll('a[href^="mailto:"]').forEach(link => {
        link.href = 'mailto:' + email;
        if (link.textContent.includes('@')) link.textContent = email;
        link.setAttribute('aria-label', 'Email the chapter at ' + email);
      }));
    }
    updateEmail(defaultEmail);
    try {
      const response = await fetch('https://tczk-admin-api.jackkinn13.workers.dev/api/public/contact');
      if (!response.ok) return;
      const {contact} = await response.json();
      if (typeof contact?.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email) ||
          !/^\+[1-9]\d{7,14}$/.test(contact.phone)) return;
      updateEmail(contact.email);
      sections.forEach(section => {
        section.querySelectorAll('a[href^="tel:"]').forEach(link => {
          link.href = 'tel:' + contact.phone;
          link.title = contact.phone;
          link.setAttribute('aria-label', 'Call the chapter at ' + contact.phone);
          if (/\d{3}/.test(link.textContent)) link.textContent = contact.phone;
        });
      });
    } catch {
      // The page's existing contact links are the fallback.
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    updatePublicContact();
    document.querySelectorAll('.hamburger').forEach(function (button) {
      if (!button.hasAttribute('role')) button.setAttribute('role', 'button');
      if (!button.hasAttribute('tabindex')) button.setAttribute('tabindex', '0');
      if (!button.hasAttribute('aria-controls')) button.setAttribute('aria-controls', 'sidebar');
      if (!button.hasAttribute('aria-expanded')) button.setAttribute('aria-expanded', 'false');
      if (!button.hasAttribute('aria-label')) button.setAttribute('aria-label', 'Open navigation');
      button.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          toggleSidebar(button);
        }
      });
    });

    // Desktop browsers often have no handler for tel: links. On desktop,
    // copy the chapter phone number instead; phones retain normal tap-to-call.
    document.querySelectorAll('.branding-header a[href^="tel:"]').forEach(function (link) {
      var phoneNumber = () => link.getAttribute('href').slice(4);
      link.setAttribute('title', phoneNumber());
      link.setAttribute('aria-label', 'Call Theta Chi Zeta Kappa at ' + phoneNumber());

      link.addEventListener('click', function (event) {
        var desktopPointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
        if (!desktopPointer) return;

        event.preventDefault();
        var label = document.querySelector('.branding-header .contact-us');
        var original = label ? label.textContent : '';

        if (navigator.clipboard && window.isSecureContext) {
          navigator.clipboard.writeText(phoneNumber()).then(function () {
            if (label) label.textContent = 'Phone copied!';
            window.setTimeout(function () {
              if (label) label.textContent = original;
            }, 1600);
          });
        } else {
          window.prompt('Chapter phone number:', phoneNumber());
        }
      });
    });
  });
})();

