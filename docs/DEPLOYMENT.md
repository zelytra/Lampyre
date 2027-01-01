# Deployment

Staging is <https://not.subterra.zelytra.fr>. Every merge into `master` that touches the game or the
chart deploys it: [`cd.yml`](../.github/workflows/cd.yml) builds the two images, pushes them to GHCR
tagged with the commit, and upgrades the Helm release `lampyre` in the namespace `lampyre`.

A deployment cuts the games for the few seconds the game server takes to be replaced, then the
players reconnect by themselves and go on. A game ends only when the new version cannot read it.

## First deployment

These steps are the owner's, once. Until they are done, `cd.yml` stops with an error that names the
missing one, and nothing reaches the cluster.

### 1. Give the repository access to the cluster

The deployment needs rights on its own namespace and nowhere else. Do not reuse the kubeconfig of
another project here. From a machine with administrator access to the cluster:

```bash
kubectl create namespace lampyre
```

```bash
kubectl -n lampyre create serviceaccount deployer
```

```bash
kubectl -n lampyre create rolebinding deployer --clusterrole=admin --serviceaccount=lampyre:deployer
```

```bash
kubectl -n lampyre apply -f - <<'YAML'
apiVersion: v1
kind: Secret
metadata:
  name: deployer-token
  annotations:
    kubernetes.io/service-account.name: deployer
type: kubernetes.io/service-account-token
YAML
```

Then build a kubeconfig that holds only this account, and store it as the `KUBECONFIG` secret of the
repository. The cluster's address must be the public one, since the workflow runs at GitHub.

```bash
bash deployment/deployer-kubeconfig.sh | gh secret set KUBECONFIG --repo zelytra/not-subterra
```

### 2. Make the two packages public

The cluster pulls without credentials. The first run of `cd.yml` pushes the packages, which are
private at first, then stops. In each package's settings on GitHub, set the visibility to public,
then run the workflow again:

- `ghcr.io/zelytra/lampyre-backend`
- `ghcr.io/zelytra/lampyre-webapp`

### 3. DNS and certificate

`not.subterra.zelytra.fr` must point to the server. cert-manager then obtains the certificate through
the `letsencrypt-prod` issuer, which the chart asks for by name.

## What the chart installs

| Object | Why it is so |
|---|---|
| `lampyre-backend`, one pod, replaced rather than rolled | The games are in its memory. |
| `lampyre-games`, a volume of 64 MiB | The copy of the games, taken back by the next pod. It uses the default storage class of the cluster. |
| `lampyre-webapp`, one pod | Static files. It also sends the security headers and, on staging, the `noindex` ones. |
| One ingress | `/api` goes to the game server, the rest to the web app. `/health` stays inside. |
| One network policy | The pods are reached through the ingress controller only, and call nothing. |

`bash deployment/helm/check-chart.sh` renders it and checks these points, as CI does.

## Going back to an earlier version

```bash
helm -n lampyre history lampyre
```

```bash
helm -n lampyre rollback lampyre <revision>
```

## Looking at it

```bash
kubectl -n lampyre get pods
```

```bash
kubectl -n lampyre logs deployment/lampyre-backend
```
