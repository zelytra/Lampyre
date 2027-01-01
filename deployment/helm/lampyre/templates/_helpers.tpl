{{/* Labels of a component. Usage: include "lampyre.labels" (dict "ctx" . "component" "webapp") */}}
{{- define "lampyre.labels" -}}
{{ include "lampyre.selector" . }}
chart: {{ printf "%s-%s" .ctx.Chart.Name .ctx.Chart.Version }}
heritage: {{ .ctx.Release.Service }}
{{- end -}}

{{/* Selector of a component. */}}
{{- define "lampyre.selector" -}}
app: {{ .ctx.Release.Name }}-{{ .component }}
release: {{ .ctx.Release.Name }}
{{- end -}}

{{/* What every pod runs under: no root, no privilege, no token for the Kubernetes API. */}}
{{- define "lampyre.podHardening" -}}
automountServiceAccountToken: false
securityContext:
  runAsNonRoot: true
  # The group of the game server's image, for its volume. The web app has none.
  fsGroup: 65532
  seccompProfile: { type: RuntimeDefault }
{{- end -}}

{{- define "lampyre.containerHardening" -}}
allowPrivilegeEscalation: false
readOnlyRootFilesystem: true
capabilities: { drop: [ALL] }
{{- end -}}
