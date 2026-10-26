// Server entry point for hosting providers (e.g. Hostinger) that look for server.js
try {
  require('./dist/server.cjs');
} catch (error) {
  console.error('Error starting server from dist/server.cjs:', error);
  process.exit(1);
}
