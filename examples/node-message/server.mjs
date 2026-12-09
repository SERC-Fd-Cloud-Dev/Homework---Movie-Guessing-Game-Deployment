import { createServer } from 'node:http';

const port = Number(process.env.PORT || 8080);
createServer((request, response) => {
  response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  response.end('A Node process is serving HTTP.\n');
}).listen(port, '0.0.0.0');
