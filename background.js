/**
 * Because of CORS in some websites it is not allowed to call
 * the StatsHunters API in the site.
 *
 * So calls are done in the background script and pushed back to
 * the content-script and then to the injected script
 */
const ext = typeof browser !== "undefined" ? browser : chrome;
ext.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.from == 'statshunters') {
    if (message.payload && message.payload.endpoint) {
      var endpoint = message.payload.endpoint;
      var hash = message.payload.hash;
      var data = message.payload.data;
      var url = message.payload.host + '/api/' + hash + '/' + endpoint;

      const target = new URL(url);
      target.search = new URLSearchParams(data).toString();

      if (typeof XMLHttpRequest !== "undefined") {
        return new Promise((resolve, reject) => {
          var xmlhttp = new XMLHttpRequest();
          xmlhttp.onreadystatechange = function(){
            if (this.readyState == 4) {
              if (this.status == 200) {
                resolve({ success: true, data: JSON.parse(this.responseText) });
              } else {
                console.error('SH background: request failed', endpoint, this.status);
                resolve({ success: false, status: this.status });
              }
            }
          };
          xmlhttp.open("GET", target.toString(), true);
          xmlhttp.send();
        });
      } else {
        fetch(target.toString())
          .then(response => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.json();
          })
          .then(data => sendResponse({ success: true, data }))
          .catch(err => sendResponse({ success: false, error: err.message }));
      }
      return true;
    }
  }
});