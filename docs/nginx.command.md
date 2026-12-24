## Reverse Proxy Nginx
```bash
sudo apt-get install -y nginx 
run ip, not wokring then htto open secirity
cd /etc/nginx/sites-available

sudo vim default

location /api { 
 rewrite ^\/api\/(.*)$ /api/$1 break;
 proxy_pass  http://localhost:3055;
 proxy_set_header Host $host;
 proxy_set_header X-Real-IP $remote_addr;
 proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}

sudo systemctl restart nginx
```
## Add domain to nginx configuration
```bash
server_name shopdev.anonystick.com www.shopdev.anonystick.com;

location / {
    proxy_pass http://localhost:3055; 
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection 'upgrade';
    proxy_set_header Host $host;
    proxy_cache_bypass $http_upgrade;
}
```
## Settings for production
Not tried on a server yet. Check with `sudo nginx -t` before `sudo systemctl reload nginx`.

In the `http` block, so in a file of its own such as `/etc/nginx/conf.d/shop.conf`:
```nginx
# Keeps connections to Node.js open instead of making one per request.
# Shorter than the 5 seconds Node.js keeps them: otherwise Nginx sends on one that was just closed, and answers 502.
upstream shop_api {
    server 127.0.0.1:3055;
    keepalive 32;
    keepalive_timeout 4s;
}

# Ten tries a minute for one address, to slow down whoever guesses passwords
limit_req_zone $binary_remote_addr zone=login:10m rate=10r/m;
limit_req_status 429;

gzip on;
gzip_proxied any;
gzip_types application/json;
gzip_min_length 1024;
```

In the `server` block, in place of `location /`:
```nginx
proxy_http_version 1.1;
# Both are needed for the open connections above
proxy_set_header Connection "";
# Nginx compresses, so Node.js does not spend its one core on it
proxy_set_header Accept-Encoding "";
proxy_set_header Host $host;
proxy_set_header X-Real-IP $remote_addr;
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;

location ~ ^/v1/api/shop/(login|signup)$ {
    limit_req zone=login burst=5 nodelay;
    proxy_pass http://shop_api;
}

location / {
    # An image may have 5 MB, and Nginx refuses more than 1 MB by itself
    client_max_body_size 6m;
    proxy_pass http://shop_api;
}
```
A `location` with a `proxy_set_header` of its own takes none of the lines above. Leave those out of the locations.
Everybody behind one address, such as an office, shares the ten tries.

## add SSL to domain
```bash
sudo add-apt-repository ppa:certbot/certbot
sudo apt-get update
sudo apt-get install python3-certbot-nginx
sudo certbot --nginx -d goldz.click
sudo certbot renew --dry-run
sudo systemctl status certbot.timer
```