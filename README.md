# Medical Clinic Booking Agent

A medical clinic booking system with a mocked REST API and an AWS Bedrock-powered conversational agent, built with Node.js and TypeScript.

## Prerequisites

- Node.js 20+
- ⚠️ **AWS credentials configured with Bedrock access** 

## Install

```bash
npm install
```

## Development

```bash
npm run dev
```

The server starts with hot-reload via nodemon.

## Production

```bash
npm run build && npm start
```

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | Port the server listens on |
| `AWS_REGION` | `ap-southeast-2` | AWS region for Bedrock |
| `BEDROCK_MODEL_ID` | `au.anthropic.claude-haiku-4-5-20251001-v1:0` | Bedrock model ID |
