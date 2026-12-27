import React from "react";
import type { Metadata } from "next";
import { AssociatesPageView } from "@/components/landing/AssociatesPageView";

export const metadata: Metadata = {
  title: "Programa de Associados — Flowik CRM",
  description:
    "Indique o Flowik CRM com seu link exclusivo e receba 20% de comissão por cada venda confirmada, com painel em tempo real e saque via PIX.",
};

export default function AssociatesPage() {
  return <AssociatesPageView />;
}
