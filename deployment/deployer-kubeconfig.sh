#!/usr/bin/env bash
# Prints a kubeconfig limited to the `deployer` account of the `lampyre` namespace, built from the
# cluster of the current context. Pipe it to `gh secret set`: it holds a credential.
# See docs/DEPLOYMENT.md, "First deployment".
set -euo pipefail

namespace=lampyre
cluster() { kubectl config view --minify --raw -o jsonpath="{.clusters[0].cluster.$1}"; }
secret() { kubectl -n "$namespace" get secret deployer-token -o jsonpath="{.data.$1}"; }

server=$(cluster server)
ca=$(secret 'ca\.crt')
token=$(secret token | base64 --decode)
if [ -z "$server" ] || [ -z "$ca" ] || [ -z "$token" ]; then
  echo "The deployer-token secret is not ready in the namespace $namespace." >&2
  exit 1
fi
case $server in
  *127.0.0.1* | *localhost*)
    echo "The current context reaches the cluster at $server, which GitHub cannot." >&2
    exit 1
    ;;
esac

cat <<YAML
apiVersion: v1
kind: Config
clusters:
  - name: cluster
    cluster:
      server: $server
      certificate-authority-data: $ca
users:
  - name: deployer
    user:
      token: $token
contexts:
  - name: deployer
    context:
      cluster: cluster
      user: deployer
      namespace: $namespace
current-context: deployer
YAML
