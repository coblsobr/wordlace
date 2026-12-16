#!/usr/bin/env bash
# Creates the Wordhoard server on Google Cloud's always-free machine (e2-micro).
# Run it in Cloud Shell (the >_ button at the top of console.cloud.google.com):
#
#   bash <(curl -fsSL https://raw.githubusercontent.com/coblsobr/wordlace/main/deploy/gcp/create-server.sh)
#
# It stays inside the free tier: e2-micro in us-central1, a 30 GB standard disk,
# and the Standard network tier (200 GB/month of free traffic). Running it again
# re-applies the setup and restarts the machine; your data is kept.
set -euo pipefail

REPO="${WORDLACE_REPO:-coblsobr/wordlace}"
NAME="${WORDLACE_NAME:-wordlace}"
ZONE="${WORDLACE_ZONE:-us-central1-a}" # free tier: us-west1, us-central1 or us-east1 only

PROJECT="$(gcloud config get-value project 2>/dev/null || true)"
if [ -z "$PROJECT" ]; then
  echo "No project selected. Pick one at the top of the Cloud console, or run: gcloud config set project YOUR_PROJECT_ID"
  exit 1
fi
echo "Setting up Wordhoard in project '$PROJECT' ($ZONE)..."

echo "1/4 Turning on Compute Engine (needs billing set up on the project; free-tier use isn't charged)..."
gcloud services enable compute.googleapis.com

echo "2/4 Opening the web ports..."
if ! gcloud compute firewall-rules describe wordlace-web >/dev/null 2>&1; then
  gcloud compute firewall-rules create wordlace-web --allow=tcp:80,tcp:443 \
    --target-tags=wordlace-web --description="Wordhoard web traffic"
fi

STARTUP="$(mktemp)"
curl -fsSL "https://raw.githubusercontent.com/$REPO/main/deploy/gcp/vm-startup.sh" -o "$STARTUP"

echo "3/4 Creating the server..."
if gcloud compute instances describe "$NAME" --zone "$ZONE" >/dev/null 2>&1; then
  gcloud compute instances add-metadata "$NAME" --zone "$ZONE" \
    --metadata wordlace-repo="$REPO" --metadata-from-file startup-script="$STARTUP"
  gcloud compute instances reset "$NAME" --zone "$ZONE"
else
  gcloud compute instances create "$NAME" --zone "$ZONE" \
    --machine-type e2-micro \
    --network-tier STANDARD \
    --image-family debian-12 --image-project debian-cloud \
    --boot-disk-size 30GB --boot-disk-type pd-standard \
    --tags wordlace-web \
    --metadata wordlace-repo="$REPO" \
    --metadata-from-file startup-script="$STARTUP"
fi

IP="$(gcloud compute instances describe "$NAME" --zone "$ZONE" --format='get(networkInterfaces[0].accessConfigs[0].natIP)')"
URL="https://${IP//./-}.sslip.io"

echo "4/4 Waiting for $URL to come up (the first start takes 3-5 minutes)..."
for _ in $(seq 1 60); do
  if curl -fsS --max-time 5 "$URL/api/health" >/dev/null 2>&1; then
    echo
    echo "Wordhoard is running at: $URL"
    echo "Open it on your phone, or put it in deploy/server-url.txt so the Android app is built with it."
    exit 0
  fi
  printf '.'
  sleep 10
done
echo
echo "It isn't answering yet. Wait a few more minutes and open $URL"
echo "To see what it's doing: gcloud compute ssh $NAME --zone $ZONE --command 'sudo tail -n 50 /var/log/wordlace-setup.log'"
