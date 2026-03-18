/* PrecioReal — Popup Script */

var COUNTRY_CONFIG = {
  mx: { domain: 'mercadolibre.com.mx', prefix: 'MLM', flag: '\uD83C\uDDF2\uD83C\uDDFD', currency: 'MXN', thousandSep: ',', decimalSep: '.' },
  ar: { domain: 'mercadolibre.com.ar', prefix: 'MLA', flag: '\uD83C\uDDE6\uD83C\uDDF7', currency: 'ARS', thousandSep: '.', decimalSep: ',' },
  co: { domain: 'mercadolibre.com.co', prefix: 'MCO', flag: '\uD83C\uDDE8\uD83C\uDDF4', currency: 'COP', thousandSep: '.', decimalSep: ',' },
  cl: { domain: 'mercadolibre.cl',     prefix: 'MLC', flag: '\uD83C\uDDE8\uD83C\uDDF1', currency: 'CLP', thousandSep: '.', decimalSep: ',' },
};

function formatPrice(price, countryCode) {
  var config = COUNTRY_CONFIG[countryCode];
  if (!config) return '$ ' + price;
  var str = price.toString();
  var sep = config.thousandSep;
  var formatted = str.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  return '$ ' + formatted;
}

document.addEventListener('DOMContentLoaded', function() {
  var fakeCountEl = document.getElementById('fake-count');
  var trackedCountEl = document.getElementById('tracked-count');
  var watchlistContainer = document.getElementById('watchlist-container');
  var emptyState = document.getElementById('empty-state');
  var masterToggle = document.getElementById('master-toggle');
  var ratePrompt = document.getElementById('rate-prompt');
  var rateLink = document.getElementById('rate-link');
  var rateDismiss = document.getElementById('rate-dismiss');
  var warningBanner = document.getElementById('warning-banner');

  function sendToActiveTab(message, callback) {
    chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
      if (tabs[0] && tabs[0].url &&
          (tabs[0].url.includes('mercadolibre.com.') || tabs[0].url.includes('mercadolibre.cl'))) {
        chrome.tabs.sendMessage(tabs[0].id, message, function(response) {
          if (chrome.runtime.lastError) return;
          if (response && !response.hasData && response.status === 'on_product') {
            warningBanner.hidden = false;
          }
          if (callback) callback(response);
        });
      }
    });
  }

  chrome.storage.local.get({
    stats: { fakeDiscountsDetected: 0, productsTracked: 0 },
    settings: { enabled: true },
  }, function(state) {
    fakeCountEl.textContent = String(state.stats.fakeDiscountsDetected);
    trackedCountEl.textContent = String(state.stats.productsTracked);
    updateToggleUI(state.settings.enabled);
  });

  function loadWatchlist() {
    chrome.runtime.sendMessage({ type: 'GET_WATCHLIST' }, function(response) {
      if (chrome.runtime.lastError || !response) return;
      renderWatchlist(response.watchlist || []);
    });
  }

  function renderWatchlist(watchlist) {
    watchlistContainer.innerHTML = '';
    if (watchlist.length === 0) {
      emptyState.hidden = false;
      return;
    }
    emptyState.hidden = true;

    chrome.storage.local.get({ prices: {} }, function(state) {
      watchlist.forEach(function(item) {
        var row = document.createElement('div');
        row.className = 'watchlist-item';
        row.setAttribute('tabindex', '0');
        row.setAttribute('role', 'button');
        row.setAttribute('aria-label', item.name + ', ' + (item.addedPrice ? formatPrice(item.addedPrice, item.country) : ''));

        var img = document.createElement('img');
        img.className = 'watchlist-thumb';
        img.src = item.image || '';
        img.alt = '';
        img.width = 40;
        img.height = 40;
        img.onerror = function() { this.style.display = 'none'; };
        row.appendChild(img);

        var info = document.createElement('div');
        info.className = 'watchlist-info';

        var name = document.createElement('div');
        name.className = 'watchlist-name';
        name.textContent = item.name || 'Producto';
        info.appendChild(name);

        // Build price key with country prefix
        var priceKey = item.country + ':' + item.productId + ':' + (item.variant || 'default');
        var history = state.prices[priceKey] || [];
        var currentPrice = history.length > 0 ? history[history.length - 1].price : item.addedPrice;

        var priceRow = document.createElement('div');
        priceRow.className = 'watchlist-price-row';

        var priceEl = document.createElement('span');
        priceEl.className = 'watchlist-price';
        priceEl.textContent = formatPrice(currentPrice, item.country);
        priceRow.appendChild(priceEl);

        if (item.addedPrice && currentPrice !== item.addedPrice) {
          var change = document.createElement('span');
          var diff = currentPrice - item.addedPrice;
          if (diff < 0) {
            change.className = 'watchlist-change watchlist-change--down';
            change.textContent = '\u2193 ' + formatPrice(Math.abs(diff), item.country);
          } else {
            change.className = 'watchlist-change watchlist-change--up';
            change.textContent = '\u2191 ' + formatPrice(diff, item.country);
          }
          priceRow.appendChild(change);
        } else {
          var noChange = document.createElement('span');
          noChange.className = 'watchlist-change';
          noChange.textContent = '\u2014';
          priceRow.appendChild(noChange);
        }

        info.appendChild(priceRow);

        // Country flag instead of platform badge
        var flag = document.createElement('span');
        flag.className = 'country-flag';
        flag.textContent = (COUNTRY_CONFIG[item.country] && COUNTRY_CONFIG[item.country].flag) || '';
        info.appendChild(flag);

        row.appendChild(info);

        var removeBtn = document.createElement('button');
        removeBtn.className = 'watchlist-remove';
        removeBtn.textContent = 'Quitar';
        removeBtn.addEventListener('click', function(e) {
          e.stopPropagation();
          chrome.runtime.sendMessage({
            type: 'WATCHLIST_REMOVE',
            productId: item.productId,
            variant: item.variant || 'default',
          }, function() {
            if (chrome.runtime.lastError) return;
            loadWatchlist();
          });
        });
        removeBtn.addEventListener('keydown', function(e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            removeBtn.click();
          }
        });
        row.appendChild(removeBtn);

        row.addEventListener('click', function() {
          if (item.url) chrome.tabs.create({ url: item.url });
        });
        row.addEventListener('keydown', function(e) {
          if (e.key === 'Enter') {
            if (item.url) chrome.tabs.create({ url: item.url });
          }
        });

        watchlistContainer.appendChild(row);
      });
    });
  }

  masterToggle.addEventListener('click', function() {
    chrome.storage.local.get({ settings: { enabled: true } }, function(state) {
      var newEnabled = !state.settings.enabled;
      var newSettings = { enabled: newEnabled, installDate: state.settings.installDate || '' };
      chrome.storage.local.set({ settings: newSettings });
      updateToggleUI(newEnabled);
    });
  });

  function updateToggleUI(enabled) {
    if (enabled) {
      masterToggle.textContent = 'Desactivar PrecioReal';
      masterToggle.setAttribute('aria-label', 'Desactivar PrecioReal');
      masterToggle.classList.remove('toggle-off');
    } else {
      masterToggle.textContent = 'Activar PrecioReal';
      masterToggle.setAttribute('aria-label', 'Activar PrecioReal');
      masterToggle.classList.add('toggle-off');
    }
  }

  function checkRatePrompt() {
    chrome.storage.local.get({
      usageCount: 0,
      hasRated: false,
      rateDismissCount: 0,
    }, function(state) {
      if (state.usageCount >= 10 && !state.hasRated && state.rateDismissCount < 3) {
        ratePrompt.hidden = false;
        rateLink.href = 'https://chromewebstore.google.com/detail/' + chrome.runtime.id;
      }
    });
  }

  rateLink.addEventListener('click', function() {
    chrome.storage.local.set({ hasRated: true });
    ratePrompt.hidden = true;
  });

  rateDismiss.addEventListener('click', function() {
    chrome.storage.local.get({ rateDismissCount: 0 }, function(state) {
      chrome.storage.local.set({ rateDismissCount: state.rateDismissCount + 1 });
    });
    ratePrompt.hidden = true;
  });

  loadWatchlist();
  checkRatePrompt();
  sendToActiveTab({ type: 'GET_PAGE_STATUS' });
});
