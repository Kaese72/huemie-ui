# Huemie UI

This UI is intended to be used with the Huemie system to visualize and act on devices in your home

## Design

Styling follows [DESIGN.md](DESIGN.md), which builds on the shared Humi guide in [`cloud-ui/DESIGN.md`](../cloud-ui/DESIGN.md).

## Development

You need an appliance to develop against. Put its address in `.env.local`
(not in git):

```
APPLIANCE_URL=https://192.168.1.10
```

Then:

> npm install
>
> npm run dev

Open http://localhost:5173/ and log in with a user on that appliance.

The development server serves the UI from your working copy and forwards the
API paths to the appliance, so no local nginx or services are needed. The paths
are listed in `vite.config.js`; a new service behind the appliance's ingress has
to be added there too.

**This is a real appliance**: everything you change or trigger in the local UI
happens there.
