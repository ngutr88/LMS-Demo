// Demo only. Keep the sample SSO, API and WebSocket behind the same access gate.
package main

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"fmt"
	"log"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"strings"
	"time"
)

const form = `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LMS VBS · Demo</title>
<style>body{background:#eef4fa;color:#10345a;margin:0;font:16px system-ui;display:grid;min-height:100dvh;place-items:center}main{margin:20px;background:white;max-width:380px;padding:32px;border-radius:16px;box-shadow:0 10px 50px #143d6314}h1{font-size:26px}p{line-height:1.6}input,button{display:block;width:100%;box-sizing:border-box;border:1px solid #aabdd2;border-radius:8px;font:inherit;padding:12px;margin:12px 0}button{color:white;background:#075a9c;cursor:pointer}</style>
<main><strong>VBS · E-Learning</strong><h1>Truy cập bản demo</h1><p>Chỉ dùng dữ liệu mẫu. Mọi thay đổi sẽ mất khi máy chủ khởi động lại.</p><form method="post" action="/_demo"><label>Mã truy cập<input type="password" name="code" required autocomplete="off"></label><button>Vào hệ thống</button></form></main></html>`

func proxy(addr string) http.Handler {
	u, err := url.Parse(addr)
	if err != nil {
		panic(err)
	}
	return &httputil.ReverseProxy{Rewrite: func(p *httputil.ProxyRequest) {
		p.SetURL(u)
		p.Out.Host = p.In.Host
		p.SetXForwarded()
		p.Out.Header.Set("X-Forwarded-Proto", "https")
		p.Out.Header.Del("Cookie")
		for _, c := range p.In.Cookies() {
			if c.Name != "__Host-demo" {
				p.Out.AddCookie(c)
			}
		}
	}}
}

func main() {
	code := os.Getenv("DEMO_ACCESS_CODE")
	if len(code) != 48 {
		log.Fatal("missing demo code")
	}
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		log.Fatal(err)
	}
	session := hex.EncodeToString(b)
	web, api := proxy("http://127.0.0.1:3000"), proxy("http://127.0.0.1:4000")
	client := http.Client{Timeout: 3 * time.Second}
	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Robots-Tag", "noindex, nofollow")
		path := r.URL.Path
		if path == "/healthz" {
			for _, addr := range []string{"http://127.0.0.1:4000/api/v1/health", "http://127.0.0.1:3000/login"} {
				res, err := client.Get(addr)
				if err != nil {
					w.WriteHeader(503)
					return
				}
				res.Body.Close()
				if res.StatusCode != 200 {
					w.WriteHeader(503)
					return
				}
			}
			fmt.Fprint(w, "ok")
			return
		}
		c, _ := r.Cookie("__Host-demo")
		if c == nil || subtle.ConstantTimeCompare([]byte(c.Value), []byte(session)) != 1 {
			w.Header().Set("Cache-Control", "no-store")
			w.Header().Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'")
			if path == "/_demo" && r.Method == "POST" {
				r.Body = http.MaxBytesReader(w, r.Body, 1024)
				if subtle.ConstantTimeCompare([]byte(r.PostFormValue("code")), []byte(code)) == 1 {
					http.SetCookie(w, &http.Cookie{Name: "__Host-demo", Value: session, Secure: true, HttpOnly: true, Path: "/", SameSite: http.SameSiteStrictMode, MaxAge: 28800})
					http.Redirect(w, r, "/login", 303)
					return
				}
				http.Error(w, "Mã truy cập không đúng. Vui lòng quay lại và thử lại.", 403)
				return
			}
			if r.Method == "GET" && (path == "/" || path == "/login") {
				w.Header().Set("Content-Type", "text/html; charset=utf-8")
				fmt.Fprint(w, form)
				return
			}
			w.WriteHeader(401)
			return
		}
		if strings.HasPrefix(path, "/api/") || strings.HasPrefix(path, "/ws/") {
			api.ServeHTTP(w, r)
		} else {
			web.ServeHTTP(w, r)
		}
	})
	s := http.Server{Addr: ":" + os.Getenv("PORT"), Handler: handler, ReadHeaderTimeout: 10 * time.Second, IdleTimeout: 90 * time.Second}
	log.Fatal(s.ListenAndServe())
}
