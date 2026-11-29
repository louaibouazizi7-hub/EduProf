# ---------- Frontend EduProf : site statique servi par nginx ----------
# À construire depuis la racine du projet : docker build -f frontend/Dockerfile .
FROM nginx:alpine

# Configuration nginx : sert le site et transmet /api/ au backend
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf

# Le site (HTML, CSS, JavaScript, Three.js)
COPY public/ /usr/share/nginx/html/

EXPOSE 80
HEALTHCHECK --interval=15s --timeout=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ > /dev/null || exit 1
