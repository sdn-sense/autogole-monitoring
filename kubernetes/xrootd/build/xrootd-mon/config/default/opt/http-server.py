"""Simple http server to serve metrics from file"""
import os.path

METRICS_FILE = '/srv/xrootd-metrics'


def app(environ, start_response):
    """WSGI app served by gunicorn: / greets, /metrics returns the metrics file"""
    path = environ.get('PATH_INFO', '/')
    if path == '/':
        status, ctype, body = '200 OK', 'text/html; charset=utf-8', b'Hello! Go to /metrics to see the metrics.'
    elif path == '/metrics':
        if os.path.isfile(METRICS_FILE):
            with open(METRICS_FILE, 'rb') as fd:
                body = fd.read()
            status, ctype = '200 OK', 'text/plain; version=0.0.4'
        else:
            status, ctype, body = '404 NOT FOUND', 'text/plain', b'File not found'
    else:
        status, ctype, body = '404 NOT FOUND', 'text/plain', b'Not found'
    start_response(status, [('Content-Type', ctype), ('Content-Length', str(len(body)))])
    return [body]
