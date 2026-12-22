#!/usr/bin/env bash
#
# Set up the HUB side of OpenShift Pipelines multicluster (MultiKueue) on a
# single cluster, so that the console plugin has real Kueue resources to work
# against: the kueue.x-k8s.io CRDs, a ClusterQueue, ResourceFlavors and
# LocalQueues.
#
# This is the hub-only path of khrm's full hub+spoke setup:
#   https://gist.github.com/khrm/9387dd2e2ed18cc62a13cc67fb864d2c
# Its spoke import, Tekton Chains and shared Tekton Results phases are not
# included here. Use the gist's osp-mc-acm-setup.sh for a real fleet.
#
# What it does, in order:
#   preflight  check oc/python3, cluster-admin, and that OSP 1.25+ is installed
#              with a Ready TektonConfig
#   fleet      install ACM (MultiClusterHub) or MCE (MultiClusterEngine) and
#              enable the managed-serviceaccount add-on the plugin needs
#   hub        set TektonConfig spec.kueue to the Hub role with fleet-manager
#              acm, then wait while the Pipelines MultiKueue plugin installs
#              cert-manager and Red Hat build of Kueue and creates the queues
#   queues     create the LocalQueue in each namespace in QUEUE_NAMESPACES
#   status     print the state of every component (read-only)
#
# "all" runs preflight, fleet, hub, queues, status. Every phase is idempotent
# and can be re-run on its own.
#
# Usage:
#   scripts/setup-multicluster-hub.sh [-c config.env] [phase ...]
#   scripts/setup-multicluster-hub.sh -h
#
# Configuration, from the environment or from a bash file given with -c
# (defaults in brackets):
#   HUB_KUBECONFIG    kubeconfig of the hub, cluster-admin
#                     [$KUBECONFIG, else ~/.kube/config: the current context]
#   FLEET             acm | mce | none (already installed) [acm]
#   ACM_CHANNEL       [the advanced-cluster-management package default channel]
#   MCE_CHANNEL       [the multicluster-engine package default channel]
#   QUEUE_NAMESPACES  namespaces that get a LocalQueue [default]
#   QUEUE_NAME        name of the LocalQueue [pipelines-queue]
#   TARGET_NAMESPACE  where OSP runs [openshift-pipelines]
#   TIMEOUT_SCALE     multiply every wait timeout [1]
#
# Requirements: oc, python3, cluster-admin on the hub, and a pull secret that
# includes registry.redhat.io. ACM needs room: a 3-node hub with ~7.5 CPU per
# node was enough with availabilityConfig Basic.
#
# NOTE: with no spoke imported, a PipelineRun in a queue namespace gets
# spec.managedBy kueue.x-k8s.io/multikueue and then stays PipelineRunPending,
# because there is nowhere to dispatch it. TektonConfig also stays at
# "TektonMulticlusterProxyAAE is not ready". Both are expected on a lone hub.
# That is why this script has no PipelineRun verify phase.

set -euo pipefail

# ----------------------------------------------------------------------------
# defaults
# ----------------------------------------------------------------------------
FLEET=${FLEET:-acm}
QUEUE_NAMESPACES=${QUEUE_NAMESPACES:-default}
QUEUE_NAME=${QUEUE_NAME:-pipelines-queue}
TARGET_NAMESPACE=${TARGET_NAMESPACE:-openshift-pipelines}
TIMEOUT_SCALE=${TIMEOUT_SCALE:-1}
CLUSTER_QUEUE=pipelines-multicluster-kueue

ALL_PHASES=(preflight fleet hub queues status)

# ----------------------------------------------------------------------------
# helpers
# ----------------------------------------------------------------------------
LOG_PREFIX=setup
log()  { printf '%s [%s] %s\n' "$(date -u +%H:%M:%S)" "$LOG_PREFIX" "$*"; }
warn() { printf '%s [%s] WARNING: %s\n' "$(date -u +%H:%M:%S)" "$LOG_PREFIX" "$*" >&2; }
die()  { printf '%s [%s] ERROR: %s\n' "$(date -u +%H:%M:%S)" "$LOG_PREFIX" "$*" >&2; exit 1; }
need() { command -v "$1" >/dev/null 2>&1 || die "$1 not found"; }

kc() { oc --kubeconfig="$HUB_KUBECONFIG" --request-timeout=60s "$@"; }
# kq: like kc, but quiet; used in conditions
kq() { kc "$@" >/dev/null 2>&1; }
# kout: like kc, prints stdout only, never fails
kout() { kc "$@" 2>/dev/null || true; }

# apply_yaml: oc apply of stdin, retried on transient API errors
apply_yaml() {
  local manifest out i
  manifest=$(cat)
  for i in 1 2 3 4 5; do
    if out=$(printf '%s\n' "$manifest" | kc apply -f - 2>&1); then
      printf '%s\n' "$out" | sed 's/^/    /'
      return 0
    fi
    if grep -qE 'Unable to connect|i/o timeout|connection refused|TLS handshake|ServiceUnavailable|etcdserver|context deadline|no endpoints available|failed calling webhook' <<<"$out"; then
      sleep 10; continue
    fi
    break
  done
  printf '%s\n' "$out" >&2
  return 1
}

# wait_for <description> <timeout seconds> <command ...>
wait_for() {
  local desc=$1 timeout=$2; shift 2
  timeout=$(( timeout * TIMEOUT_SCALE ))
  local end=$(( $(date +%s) + timeout )) next_note=$(( $(date +%s) + 60 ))
  log "waiting for ${desc} (up to ${timeout}s)"
  until "$@"; do
    if [ "$(date +%s)" -ge "$end" ]; then
      die "timed out waiting for ${desc}"
    fi
    if [ "$(date +%s)" -ge "$next_note" ]; then
      log "  still waiting for ${desc}"
      next_note=$(( $(date +%s) + 60 ))
    fi
    sleep 10
  done
  log "  ${desc}: done"
}

# cond_true <resource> <name> <condition> [namespace]
cond_true() {
  local res=$1 name=$2 cond=$3 ns=${4:-}
  [ "$(kout get "$res" "$name" ${ns:+-n "$ns"} -o jsonpath="{.status.conditions[?(@.type==\"$cond\")].status}")" = True ]
}

api_served() { kq get --raw "/apis/$1"; }

# csv_succeeded <package>: the package's installed CSV is Succeeded
csv_succeeded() {
  local pkg=$1 csv
  csv=$(kout get subscriptions.operators.coreos.com -A \
    -o jsonpath="{range .items[?(@.spec.name==\"$pkg\")]}{.metadata.namespace}/{.status.installedCSV}{\"\\n\"}{end}" | head -n 1)
  [ -n "${csv#*/}" ] || return 1
  [ "$(kout get csv "${csv#*/}" -n "${csv%%/*}" -o jsonpath='{.status.phase}')" = Succeeded ]
}

default_channel() {
  kout get packagemanifest "$1" -n openshift-marketplace -o jsonpath='{.status.defaultChannel}'
}

plugin_apis_ready() { api_served cert-manager.io/v1 && api_served kueue.x-k8s.io/v1beta1; }

mch_running() {
  [ "$(kout get multiclusterhub multiclusterhub -n open-cluster-management -o jsonpath='{.status.phase}')" = Running ]
}
mce_available() {
  [ "$(kout get multiclusterengine -o jsonpath='{.items[0].status.phase}')" = Available ]
}
mce_msa_enabled() {
  [ "$(kout get multiclusterengine -o jsonpath='{.items[0].spec.overrides.components[?(@.name=="managedserviceaccount")].enabled}')" = true ]
}

# ----------------------------------------------------------------------------
# phase: preflight
# ----------------------------------------------------------------------------
phase_preflight() {
  LOG_PREFIX=preflight
  need oc; need python3

  kq auth can-i '*' '*' --all-namespaces \
    || die "need cluster-admin on the hub (oc --kubeconfig=$HUB_KUBECONFIG whoami)"
  log "cluster: $(kout whoami --show-server) as $(kout whoami)"
  log "OCP version: $(kout get clusterversion version -o jsonpath='{.status.desired.version}')"

  kq get crd tektonconfigs.operator.tekton.dev \
    || die "OpenShift Pipelines is not installed. Install OSP 1.25 or later first (see the gist's 'osp' phase)."

  local csv
  csv=$(kout get subscriptions.operators.coreos.com -A \
    -o jsonpath='{range .items[?(@.spec.name=="openshift-pipelines-operator-rh")]}{.status.installedCSV}{"\n"}{end}' | head -n 1)
  [ -n "$csv" ] || die "no openshift-pipelines-operator-rh Subscription found"
  log "OSP CSV: $csv"

  # MultiKueue on the hub needs the Kueue support that landed in OSP 1.25.
  case "${csv#openshift-pipelines-operator-rh.v}" in
    1.2[5-9]*|1.[3-9][0-9]*|[2-9].*) : ;;
    *) warn "$csv is older than 1.25; spec.kueue multicluster may not exist" ;;
  esac

  kq get tektonconfig config || die "TektonConfig 'config' not found"

  # Do not hard-wait on TektonConfig Ready here. If spec.kueue is already
  # enabled, TektonKueue holds Ready at False with
  #   "Dependency missing: API cert-manager.io/v1 does not exist"
  # until cert-manager exists -- and cert-manager is installed by the MultiKueue
  # plugin, which the later 'hub' phase turns on. Waiting here would deadlock.
  # So: accept an unready TektonConfig when only TektonKueue is to blame, and
  # fail on any other unready component.
  local ready reason
  ready=$(kout get tektonconfig config -o jsonpath='{.status.conditions[?(@.type=="Ready")].status}')
  reason=$(kout get tektonconfig config -o jsonpath='{.status.conditions[?(@.type=="Ready")].message}')
  if [ "$ready" = True ]; then
    log "TektonConfig Ready"
  elif [ -z "${reason##*TektonKueue*}" ] && [ -n "${reason##*Components not in ready state:*,*}" ]; then
    log "TektonConfig not Ready, TektonKueue only: ${reason}"
    log "  expected before the 'hub' phase installs cert-manager; continuing"
  else
    die "TektonConfig is not Ready for a reason other than TektonKueue: ${reason:-<no message>}"
  fi
}

# ----------------------------------------------------------------------------
# phase: fleet (ACM or MCE on the hub)
# ----------------------------------------------------------------------------
subscribe_hub() { # <namespace> <package> <channel>
  local ns=$1 pkg=$2 channel=$3
  [ -n "$channel" ] || die "no channel for $pkg; is it in the redhat-operators catalog?"
  log "subscribing to $pkg on channel $channel in $ns"
  apply_yaml <<EOF
apiVersion: v1
kind: Namespace
metadata:
  name: ${ns}
---
apiVersion: operators.coreos.com/v1
kind: OperatorGroup
metadata:
  name: ${ns}
  namespace: ${ns}
spec:
  targetNamespaces:
  - ${ns}
---
apiVersion: operators.coreos.com/v1alpha1
kind: Subscription
metadata:
  name: ${pkg}
  namespace: ${ns}
spec:
  name: ${pkg}
  channel: ${channel}
  source: redhat-operators
  sourceNamespace: openshift-marketplace
  installPlanApproval: Automatic
EOF
  wait_for "${pkg} CSV Succeeded" 900 csv_succeeded "$pkg"
}

phase_fleet() {
  LOG_PREFIX=fleet
  case "$FLEET" in
    acm)
      subscribe_hub open-cluster-management advanced-cluster-management \
        "${ACM_CHANNEL:-$(default_channel advanced-cluster-management)}"
      wait_for "MultiClusterHub CRD" 300 kq get crd multiclusterhubs.operator.open-cluster-management.io
      apply_yaml <<'EOF'
apiVersion: operator.open-cluster-management.io/v1
kind: MultiClusterHub
metadata:
  name: multiclusterhub
  namespace: open-cluster-management
spec:
  availabilityConfig: Basic
EOF
      wait_for "MultiClusterHub Running" 2700 mch_running
      ;;
    mce)
      subscribe_hub multicluster-engine multicluster-engine \
        "${MCE_CHANNEL:-$(default_channel multicluster-engine)}"
      wait_for "MultiClusterEngine CRD" 300 kq get crd multiclusterengines.multicluster.openshift.io
      if ! kq get multiclusterengine multiclusterengine; then
        apply_yaml <<'EOF'
apiVersion: multicluster.openshift.io/v1
kind: MultiClusterEngine
metadata:
  name: multiclusterengine
spec:
  availabilityConfig: Basic
EOF
      fi
      ;;
    none) log "FLEET=none: ACM or MCE must already be installed" ;;
    *) die "FLEET must be acm, mce or none" ;;
  esac

  wait_for "MultiClusterEngine" 900 kq get multiclusterengine

  # The Pipelines MultiKueue plugin uses ManagedServiceAccount to reach spokes.
  # Enable it now even on a lone hub, so importing a spoke later needs no change.
  if ! mce_msa_enabled; then
    local mce
    mce=$(kout get multiclusterengine -o jsonpath='{.items[0].metadata.name}')
    log "enabling the managedserviceaccount component of MultiClusterEngine/$mce"
    python3 -I - "$HUB_KUBECONFIG" "$mce" <<'PY'
import json, subprocess, sys
cfg, name = sys.argv[1], sys.argv[2]
obj = json.loads(subprocess.check_output(
    ["oc", "--kubeconfig", cfg, "get", "multiclusterengine", name, "-o", "json"]))
comps = obj.get("spec", {}).get("overrides", {}).get("components", [])
for c in comps:
    if c.get("name") == "managedserviceaccount":
        c["enabled"] = True
        break
else:
    comps.append({"name": "managedserviceaccount", "enabled": True})
subprocess.check_call(["oc", "--kubeconfig", cfg, "patch", "multiclusterengine", name,
                       "--type=merge", "-p",
                       json.dumps({"spec": {"overrides": {"components": comps}}})])
PY
  fi

  wait_for "MultiClusterEngine Available" 1800 mce_available
  local gv
  for gv in cluster.open-cluster-management.io/v1 \
            authentication.open-cluster-management.io/v1beta1 \
            work.open-cluster-management.io/v1; do
    wait_for "API $gv" 600 api_served "$gv"
  done
  wait_for "ClusterManagementAddOn managed-serviceaccount" 600 \
    kq get clustermanagementaddon managed-serviceaccount
}

# ----------------------------------------------------------------------------
# phase: hub
# ----------------------------------------------------------------------------
# Do NOT install cert-manager or Red Hat build of Kueue by hand: the Pipelines
# MultiKueue plugin installs both, creates the Kueue CR, and creates the
# ClusterQueue and ResourceFlavor. Installing them yourself can conflict.
phase_hub() {
  LOG_PREFIX=hub
  log "setting TektonConfig spec.kueue to the Hub role (fleet-manager acm)"
  kc patch tektonconfig config --type=merge -p \
    '{"spec":{"kueue":{"disabled":false,"multi-cluster-disabled":false,"multi-cluster-role":"Hub","fleet-manager":"acm"}}}' \
    | sed 's/^/    /'

  wait_for "TektonKueue created" 300 kq get tektonkueue kueue
  wait_for "MultiKueue plugin deployment" 900 \
    kq get deploy pipelines-multikueue-plugin-controller -n "$TARGET_NAMESPACE"
  # TektonKueue reports "ACM plugin installation is not ready", then
  # "Dependency missing: ..." while the plugin installs these two operators.
  wait_for "cert-manager and Kueue APIs (installed by the plugin)" 1800 plugin_apis_ready
  wait_for "TektonKueue Ready" 1800 cond_true tektonkueue kueue Ready
  wait_for "ClusterQueue ${CLUSTER_QUEUE}" 600 kq get clusterqueue "$CLUSTER_QUEUE"
}

# ----------------------------------------------------------------------------
# phase: queues
# ----------------------------------------------------------------------------
# The plugin creates the LocalQueue only in 'default'. Every other namespace
# that should run PipelineRuns needs its own; without it a run stays
# PipelineRunPending with "LocalQueue <name> doesn't exist" on its Workload.
phase_queues() {
  LOG_PREFIX=queues
  wait_for "ClusterQueue ${CLUSTER_QUEUE}" 600 kq get clusterqueue "$CLUSTER_QUEUE"

  # Follow the version the cluster actually serves: the CRD moved v1beta1 -> v1beta2.
  local api=kueue.x-k8s.io/v1beta2
  api_served "$api" || api=kueue.x-k8s.io/v1beta1
  log "using $api for LocalQueues"

  local ns
  for ns in $QUEUE_NAMESPACES; do
    kq get namespace "$ns" || kc create namespace "$ns" | sed 's/^/    /'
    if kq get localqueue "$QUEUE_NAME" -n "$ns"; then
      log "LocalQueue $ns/$QUEUE_NAME exists"
      continue
    fi
    apply_yaml <<EOF
apiVersion: ${api}
kind: LocalQueue
metadata:
  name: ${QUEUE_NAME}
  namespace: ${ns}
spec:
  clusterQueue: ${CLUSTER_QUEUE}
EOF
  done
}

# ----------------------------------------------------------------------------
# phase: status (read-only)
# ----------------------------------------------------------------------------
row() { printf '  %-42s %s\n' "$1" "${2:-<none>}"; }

phase_status() {
  LOG_PREFIX=status
  echo
  echo "Hub: $(kout whoami --show-server)"
  echo
  echo "Operators"
  row "OSP CSV" "$(kout get subscriptions.operators.coreos.com -A -o jsonpath='{range .items[?(@.spec.name=="openshift-pipelines-operator-rh")]}{.status.installedCSV}{end}')"
  row "ACM CSV" "$(kout get subscriptions.operators.coreos.com -A -o jsonpath='{range .items[?(@.spec.name=="advanced-cluster-management")]}{.status.installedCSV}{end}')"
  row "Kueue CSV" "$(kout get subscriptions.operators.coreos.com -A -o jsonpath='{range .items[?(@.spec.name=="kueue-operator")]}{.status.installedCSV}{end}')"
  row "cert-manager CSV" "$(kout get subscriptions.operators.coreos.com -A -o jsonpath='{range .items[?(@.spec.name=="openshift-cert-manager-operator")]}{.status.installedCSV}{end}')"

  echo
  echo "Fleet"
  row "MultiClusterHub phase" "$(kout get multiclusterhub multiclusterhub -n open-cluster-management -o jsonpath='{.status.phase}')"
  row "MultiClusterEngine phase" "$(kout get multiclusterengine -o jsonpath='{.items[0].status.phase}')"
  row "managed-serviceaccount add-on" "$(mce_msa_enabled && echo enabled || echo disabled)"
  row "ManagedClusters" "$(kout get managedcluster -o jsonpath='{range .items[*]}{.metadata.name}{" "}{end}')"

  echo
  echo "Pipelines / Kueue"
  row "TektonConfig spec.kueue" "$(kout get tektonconfig config -o jsonpath='{.spec.kueue}')"
  row "TektonConfig Ready" "$(kout get tektonconfig config -o jsonpath='{.status.conditions[?(@.type=="Ready")].status}')"
  row "TektonKueue Ready" "$(kout get tektonkueue kueue -o jsonpath='{.status.conditions[?(@.type=="Ready")].status}')"
  row "TektonKueue message" "$(kout get tektonkueue kueue -o jsonpath='{.status.conditions[?(@.type=="Ready")].message}')"
  row "plugin deployment" "$(kout get deploy pipelines-multikueue-plugin-controller -n "$TARGET_NAMESPACE" -o jsonpath='{.status.readyReplicas}/{.status.replicas} ready')"
  row "kueue.x-k8s.io served" "$(for v in v1beta1 v1beta2; do api_served "kueue.x-k8s.io/$v" && printf '%s ' "$v"; done)"
  row "Kueue CR" "$(kout get kueues.kueue.openshift.io cluster -o jsonpath='{.metadata.name}')"

  echo
  echo "Queues"
  kout get resourceflavor -o custom-columns=RESOURCEFLAVOR:.metadata.name --no-headers | sed 's/^/  /'
  kout get clusterqueue -o custom-columns=CLUSTERQUEUE:.metadata.name,PENDING:.status.pendingWorkloads,ADMITTED:.status.admittedWorkloads --no-headers | sed 's/^/  /'
  kout get localqueue -A -o custom-columns=NAMESPACE:.metadata.namespace,LOCALQUEUE:.metadata.name,CLUSTERQUEUE:.spec.clusterQueue --no-headers | sed 's/^/  /'

  echo
  if [ -z "$(kout get managedcluster -o jsonpath='{.items[*].metadata.name}')" ]; then
    echo "  No spoke imported. PipelineRuns in a queue namespace will get"
    echo "  spec.managedBy kueue.x-k8s.io/multikueue and stay PipelineRunPending,"
    echo "  and TektonConfig stays at 'TektonMulticlusterProxyAAE is not ready'."
    echo "  Both are expected on a hub with no spokes."
  fi
  echo
}

# ----------------------------------------------------------------------------
# main
# ----------------------------------------------------------------------------
usage() { sed -n '2,/^set -euo/{/^set -euo/d;s/^#\{1,2\} \{0,1\}//;p;}' "$0"; }

main() {
  local config=""
  while getopts ":c:h" opt; do
    case "$opt" in
      c) config=$OPTARG ;;
      h) usage; exit 0 ;;
      :) die "-$OPTARG needs a value" ;;
      *) die "unknown option -$OPTARG (try -h)" ;;
    esac
  done
  shift $((OPTIND - 1))

  if [ -n "$config" ]; then
    [ -f "$config" ] || die "config file not found: $config"
    # shellcheck disable=SC1090
    . "$config"
  fi

  HUB_KUBECONFIG=${HUB_KUBECONFIG:-${KUBECONFIG:-$HOME/.kube/config}}
  [ -f "$HUB_KUBECONFIG" ] || die "kubeconfig not found: $HUB_KUBECONFIG"
  export HUB_KUBECONFIG

  local phases=("$@")
  if [ ${#phases[@]} -eq 0 ] || [ "${phases[0]}" = all ]; then
    phases=("${ALL_PHASES[@]}")
  fi

  local p
  for p in "${phases[@]}"; do
    case "$p" in
      preflight|fleet|hub|queues|status) ;;
      *) die "unknown phase: $p (valid: ${ALL_PHASES[*]}, all)" ;;
    esac
  done

  local start=$(date +%s)
  for p in "${phases[@]}"; do
    LOG_PREFIX=$p
    log "=== phase ${p} ==="
    "phase_${p}"
  done
  LOG_PREFIX=setup
  log "done in $(( ($(date +%s) - start) / 60 ))m $(( ($(date +%s) - start) % 60 ))s"
}

main "$@"
