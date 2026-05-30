import http from 'http';
const PORT = parseInt(process.env.PORT || '20396');

console.log(`Starting on PORT=${PORT} (env PORT=${process.env.PORT})`);

process.on('SIGTERM', () => console.log('GOT SIGTERM'));
process.on('SIGINT', () => console.log('GOT SIGINT'));
process.on('exit', (code) => console.log(`EXITING with code ${code}`));
process.on('uncaughtException', (err) => console.log('UNCAUGHT:', err));

const server = http.createServer((req, res) => {
  res.writeHead(200, {'content-type': 'text/plain'});
  res.end('OK');
});

server.on('error', (err) => console.log('SERVER ERROR:', err));

server.listen(PORT, '0.0.0.0', () => {
  console.log('Listening on ' + PORT);
  console.log('Server address:', JSON.stringify(server.address()));
});

setInterval(() => {
  console.log(`[heartbeat] alive, port=${PORT}`);
}, 10000);
