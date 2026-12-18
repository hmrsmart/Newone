// Safe SPA navigation helper delegating authentication to server-side Google OAuth 2.0 sessions (/auth/google).
(function () {
  var startingLocation = window.location.pathname + window.location.search;

  function renderPage(mypage, skipPush) {
    if (!mypage || typeof mypage !== 'string') return;
    var ipage = mypage.split('?')[0].replace(/^\/+/, '');

    if (ipage === 'home' || ipage === '#' || ipage === '') {
      if (!skipPush) {
        history.pushState({ page: 'home' }, '', '/');
      }
      ipage = 'home';
    } else {
      if (ipage.indexOf('..') !== -1 || !/^[a-zA-Z0-9._-]+$/.test(ipage)) {
        return;
      }
      if (!skipPush) {
        history.pushState({ page: mypage }, '', mypage.charAt(0) === '/' ? mypage : '/' + mypage);
      }
    }

    $.get('/' + ipage + '.ejs', function (contsy) {
      $('#mycontent').html(contsy);
    }).fail(function () {
      $('#mycontent').html('<div class="alert alert-warning m-4" role="alert">تعذر تحميل الصفحة المطلوبة.</div>');
    });
  }

  function signout() {
    var form = document.createElement('form');
    form.method = 'POST';
    form.action = '/logout';
    if (typeof csrfp !== 'undefined' && csrfp) {
      var input = document.createElement('input');
      input.type = 'hidden';
      input.name = '_csrf';
      input.value = csrfp;
      form.appendChild(input);
    }
    document.body.appendChild(form);
    form.submit();
  }

  window.renderPage = renderPage;
  window.signout = signout;

  window.onpopstate = function (event) {
    if (event.state && event.state.page) {
      renderPage(event.state.page, true);
    }
  };

  jQuery.cachedScript = function (url, options) {
    return jQuery.ajax($.extend(options || {}, {
      dataType: 'script',
      cache: true,
      url: url
    }));
  };

  $.get('/menu', function (contsy) {
    $('#myasid').append(contsy);
  });

  renderPage(startingLocation, true);
})();