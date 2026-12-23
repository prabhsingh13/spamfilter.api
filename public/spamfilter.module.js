/*
 * Spam Filter link/username validator (Module 2), single source of truth.
 *
 * Served at: https://spamfilter-api.vercel.app/spamfilter.module.js
 *
 * Panel usage (e.g. pscheapsmm.com order form):
 *   <input type="text" id="link" name="link" class="form-control" required>
 *   <script>window.SPAM_FILTER_API_BASE = 'https://spamfilter-api.vercel.app';</script>
 *   <script src="https://spamfilter-api.vercel.app/spamfilter.module.js" defer></script>
 *
 * The module auto-creates the status elements (#link-error, #link-success,
 * #link-loading) when the input's parent does not already contain them, so no
 * markup changes are required on the panel page. Only the input's id="link"
 * matters.
 *
 * Same-origin pages (the bundled demo) can omit SPAM_FILTER_API_BASE; requests
 * then go to /api/checkProfile on the current origin.
 */
(function () {
    'use strict';

    var API_BASE = (typeof window.SPAM_FILTER_API_BASE === 'string')
        ? window.SPAM_FILTER_API_BASE.replace(/\/+$/, '')
        : '';
    var REQUEST_TIMEOUT_MS = 12000;

    document.addEventListener('DOMContentLoaded', function () {
        var linkInput = document.getElementById('link');
        if (!linkInput) return;

        function createDiv(id, className, text) {
            var div = document.getElementById(id);
            if (!div) {
                div = document.createElement('div');
                div.id = id;
                div.className = className;
                div.textContent = text || '';
                if (linkInput.parentNode) linkInput.parentNode.appendChild(div);
            }
            return div;
        }

        var errorDiv = createDiv('link-error', 'text-danger mt-2');
        var successDiv = createDiv('link-success', 'text-success mt-2');
        var loadingDiv = createDiv('link-loading', 'text-primary mt-2', '\u23F3 Checking, please wait...');
        loadingDiv.style.display = 'none';

        var inFlight = null;

        function abortPendingCheck() {
            if (inFlight) {
                inFlight.abort();
                inFlight = null;
            }
        }

        function showError(html) {
            errorDiv.innerHTML = html;
            errorDiv.style.display = 'block';
            successDiv.style.display = 'none';
            linkInput.classList.remove('is-valid');
            linkInput.classList.add('is-invalid');
        }

        function showSuccess(text) {
            successDiv.textContent = text;
            successDiv.style.display = 'block';
            errorDiv.style.display = 'none';
            linkInput.classList.remove('is-invalid');
            linkInput.classList.add('is-valid');
        }

        function extractAllUrls(text) {
            var regex = /(https?:\/\/[^\s]+)/gi;
            return text.match(regex) || [];
        }

        function extractUsername(raw) {
            var original = raw.trim();
            var clean = original.replace(/^@/, '');
            var usernameRegex = /^[a-zA-Z0-9._]{1,30}$/;
            if (usernameRegex.test(clean)) return { original: original, clean: clean };
            return null;
        }

        function isInstagram(url) {
            try {
                return new URL(url).hostname.replace(/^www\./, '').endsWith('instagram.com');
            } catch (e) {
                return false;
            }
        }

        function cleanInstagramURL(url) {
            try {
                var u = new URL(url);
                var parts = u.pathname.split('/').filter(Boolean);
                if (!parts.length) return url;

                var reserved = ['reel', 'reels', 'p', 'stories', 'share'];
                var media = ['reel', 'reels', 'p'];
                var first = parts[0].toLowerCase();

                // Stories/share links carry state in the query string, so keep it.
                if (first === 'stories' || first === 'share') return url;

                var isProfile = reserved.indexOf(first) === -1;
                var isMedia = media.indexOf(first) !== -1;

                if (isProfile || isMedia) {
                    return 'https://' + u.host + '/' + parts.join('/') + '/';
                }
                return url;
            } catch (e) {
                return url;
            }
        }

        function detectInstagramRoute(url) {
            try {
                var parts = new URL(url).pathname.split('/').filter(Boolean);
                var first = parts[0] && parts[0].toLowerCase();
                if (!first) return 'unknown';
                if (first === 'reel' || first === 'reels' || first === 'p') return 'media';
                if (first === 'stories' || first === 'share') return 'non_profile';
                return 'profile';
            } catch (e) {
                return 'unknown';
            }
        }

        function profileUsername(url) {
            try {
                var parts = new URL(url).pathname.split('/').filter(Boolean);
                return extractUsername(parts[0] || '') ? extractUsername(parts[0]).clean : null;
            } catch (e) {
                return null;
            }
        }

        function parseInput(raw) {
            raw = raw.trim();
            var urls = extractAllUrls(raw);
            if (urls.length > 1) return { type: 'multi_link_error' };

            if (urls.length === 1) {
                var url = urls[0];
                if (isInstagram(url)) return { type: 'instagram_link', value: cleanInstagramURL(url) };
                return { type: 'generic_link', value: url };
            }

            var usernameData = extractUsername(raw);
            if (usernameData) return { type: 'username', original: usernameData.original, clean: usernameData.clean };

            if (raw.length > 30) return { type: 'invalid_long' };
            if (raw.length > 0) return { type: 'invalid_short' };
            return { type: 'empty' };
        }

        function checkProfileStatus(username) {
            abortPendingCheck();
            inFlight = new AbortController();
            var signal = inFlight.signal;
            var timer = setTimeout(function () { inFlight.abort(); }, REQUEST_TIMEOUT_MS);

            loadingDiv.style.display = 'block';
            errorDiv.style.display = 'none';
            successDiv.style.display = 'none';

            fetch(API_BASE + '/api/checkProfile?username=' + encodeURIComponent(username), { signal: signal })
                .then(function (response) {
                    if (!response.ok) {
                        var message = response.status === 404
                            ? 'Profile not found. Check the link or username.'
                            : 'API Error: ' + response.status;
                        throw new Error(message);
                    }
                    return response.json();
                })
                .then(function (result) {
                    clearTimeout(timer);
                    loadingDiv.style.display = 'none';
                    if (inFlight && inFlight.signal === signal) inFlight = null;

                    if (!result || !result.data) {
                        showError('\u274C Unable to verify profile. Try again later.');
                        return;
                    }

                    var isPrivate = result.data.is_private === true;
                    var spamFlag = result.data.spam_follower_setting_enabled === true;

                    if (isPrivate) {
                        showError('\u274C Profile is private.<br>Please make it public before placing an order.');
                    } else if (spamFlag) {
                        showError('\u274C "Flag for Review" is ON.<br>Please turn it OFF before placing an order.<br><span style="color:#555;">Ignore, if you just turned it off.</span>');
                    } else {
                        showSuccess('\u2705 Account is Public, You can place an order.');
                    }
                })
                .catch(function (err) {
                    clearTimeout(timer);
                    if (inFlight && inFlight.signal === signal) inFlight = null;
                    if (err && err.name === 'AbortError') return;
                    loadingDiv.style.display = 'none';
                    errorDiv.textContent = '\u274C Error: ' + (err && err.message ? err.message : 'request failed');
                    errorDiv.style.display = 'block';
                    successDiv.style.display = 'none';
                    linkInput.classList.remove('is-valid');
                    linkInput.classList.add('is-invalid');
                });
        }

        function validate() {
            var raw = linkInput.value.trim();

            abortPendingCheck();
            linkInput.classList.remove('is-valid', 'is-invalid');
            errorDiv.style.display = 'none';
            errorDiv.textContent = '';
            successDiv.style.display = 'none';
            loadingDiv.style.display = 'none';

            if (!raw) return;

            var parsed = parseInput(raw);

            if (parsed.type === 'multi_link_error') {
                showError('\u274C Too many links detected.');
                return;
            }

            if (parsed.type === 'invalid_long' || parsed.type === 'invalid_short') {
                showError('\u274C Invalid input. Enter a valid link or username.');
                return;
            }

            if (parsed.type === 'instagram_link') {
                linkInput.value = parsed.value;
                var route = detectInstagramRoute(parsed.value);

                if (route === 'profile') {
                    var username = profileUsername(parsed.value);
                    if (username) {
                        checkProfileStatus(username);
                    } else {
                        showError('\u274C Could not read a username from that Instagram link.');
                    }
                    return;
                }

                showSuccess('\u2705 Valid Instagram link.');
                return;
            }

            if (parsed.type === 'username') {
                linkInput.value = parsed.original;
                // Bare usernames are verified through the API as well, so the
                // same public/flag check covers username-only orders.
                checkProfileStatus(parsed.clean);
                return;
            }

            if (parsed.type === 'generic_link') {
                linkInput.value = parsed.value;
                showSuccess('\u2705 Valid link.');
                return;
            }
        }

        linkInput.addEventListener('blur', validate);
        // Enter inside the input should validate too, not submit the form early.
        linkInput.addEventListener('keydown', function (event) {
            if (event.key === 'Enter') {
                event.preventDefault();
                validate();
            }
        });
    });
})();
