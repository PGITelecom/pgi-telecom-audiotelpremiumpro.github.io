FROM node:22-alpine AS build
WORKDIR /app
COPY . .
RUN node scripts/build-static.mjs
FROM node:22-alpine
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY --from=build /app/scripts/lab-qa-server.mjs ./scripts/lab-qa-server.mjs
COPY --from=build /app/backend/src/vercel-sva-diagnostic.mjs ./backend/src/vercel-sva-diagnostic.mjs
USER node
EXPOSE 8080
CMD ["node","scripts/lab-qa-server.mjs"]
