FROM node:22-alpine
WORKDIR /app
COPY . /app
ENV PORT=8080 DATA_DIR=/data
EXPOSE 8080
VOLUME ["/data"]
USER node
CMD ["node", "server/server.js"]
