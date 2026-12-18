var startingLocation = window.location.pathname + window.location.search;

renderPage(startingLocation, true);

function renderPage(mypage, skipPush) {
  if (!mypage || typeof mypage !== 'string') return;
  var ipage = mypage.split('?')[0].replace(/^\/+/, '');

  if (ipage === 'home' || ipage === '#' || ipage === '') {
    if (!skipPush) {
      history.pushState({ page: 'home' }, null, '/');
    }
    ipage = 'home';
  } else {
    if (ipage.indexOf('..') !== -1 || !/^[a-zA-Z0-9._-]+$/.test(ipage)) {
      return;
    }
    if (!skipPush) {
      history.pushState({ page: mypage }, null, mypage.startsWith('/') ? mypage : '/' + mypage);
    }
  }

  $.get('/' + ipage + '.ejs', function(contsy) {
    $('#mycontent').html(contsy);
  }).fail(function() {
    $('#mycontent').html('<div class="alert alert-warning m-4" role="alert">تعذر تحميل الصفحة المطلوبة.</div>');
  });
}

window.onpopstate = function(event) {
  if (event.state && event.state.page) {
    renderPage(event.state.page, true);
  }
};

jQuery.cachedScript = function(url, options) {
  return jQuery.ajax($.extend(options || {}, {
    dataType: 'script',
    cache: true,
    url: url
  }));
};

if ($('#myasid').children().length === 0) {
  $.get('/menu', function(contsy) {
    $('#myasid').html(contsy);
  }).fail(function(xhr) {
    console.warn('Failed to load side menu:', xhr && xhr.status);
  });
}
