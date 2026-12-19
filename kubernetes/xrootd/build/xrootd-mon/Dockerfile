FROM opensciencegrid/software-base:25-el9-release

# Update first: the base image is rebuilt daily, but errata can land in between.
RUN dnf -y update && \
    dnf -y install xrootd-client gfal2-util-scripts gfal2-all python3-gfal2 \
                   python3-gunicorn python3-pyyaml python3-prometheus_client \
                   voms-clients-cpp && \
    dnf clean all

RUN mkdir -p /opt/ && mkdir -p /srv/
ADD config/default/etc/supervisord.d/10-xrootd.conf /etc/supervisord.d/10-xrootd.conf
ADD config/default/opt/xroot-mon.py /opt/xroot-mon.py
ADD config/default/opt/http-server.py /opt/http-server.py

# Get latest CA's — timeout per-CA to avoid hanging on unreachable CRL endpoints
RUN fetch-crl -p 10 -T 10 || echo "Supress warnings."
