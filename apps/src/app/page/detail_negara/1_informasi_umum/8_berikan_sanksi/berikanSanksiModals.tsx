"use client";
import React from "react";
import { createPortal } from "react-dom";

import NotebookModalWrapper from "@/app/page/navigasi_menu/2_navigasi_bawah/NotebookModalWrapper";
import RootInfoModalHeader from "@/app/page/root_modals_design_menu/RootInfoModalHeader";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";
import CountryPrompt from "../CountryPrompt";
interface BerikanSanksiModalProps {
	isOpen: boolean;
	countryName?: string | null;
	currentNetBalance?: number;
	reductionPercent?: number;
	onClose: () => void;
	onConfirm: () => void;
}

export default function BerikanSanksiModal({
	isOpen,
	countryName,
	currentNetBalance = 0,
	reductionPercent = 5,
	onClose,
	onConfirm,
}: BerikanSanksiModalProps) {
	const { t, language } = useLanguage();
	if (!isOpen) return null;

	const netBalanceMultiplier = currentNetBalance >= 0
		? 1 - reductionPercent / 100
		: 1 + reductionPercent / 100;
	const reducedNetBalance = currentNetBalance * netBalanceMultiplier;
	const formatNetBalance = (value: number) =>
		`${value >= 0 ? '+' : ''}${value.toLocaleString(language, { maximumFractionDigits: 0 })} NEO`;

	const modalContent = (
		<NotebookModalWrapper compact zIndexClass="z-[100000001]" frameClassName="root-confirm-modal-frame">
			{/* Container Modal Lebih Lebar dan Panjang */}
			<div className="w-full flex flex-col p-4 sm:p-5 font-sans text-white">
				
				{/* Area Konten */}
				<div className="flex-1">
					<RootInfoModalHeader title={t("detail_negara_ai.sanction.title")} onClose={onClose} size="compact" />
					
					<p className="text-sm sm:text-base text-root-text mb-4 leading-relaxed">
						<CountryPrompt template={t("detail_negara_ai.sanction.promptPrefix")} countryName={countryName} /> {t("detail_negara_ai.sanction.promptMid")}.
					</p>
					
					<div
						className="mb-6 rounded-xl border border-root-accent/20 bg-root-canvas p-4 text-sm sm:text-base text-root-text"
						data-current-net-balance={formatNetBalance(currentNetBalance)}
						data-net-balance-after-sanction={formatNetBalance(reducedNetBalance)}
					>
						<div className="flex justify-between gap-3">
							<span className="text-root-subtle">{t("detail_negara_ai.sanction.impactPerSanction")}</span>
							<strong className="text-rose-400">-{reductionPercent}%</strong>
						</div>
					</div>
				</div>

				{/* Area Tombol di bagian paling bawah (Diperkecil) */}
				<div className="flex flex-col sm:flex-row gap-3 justify-end mt-6 pt-4 border-t border-root-accent/20">
					<button
						onClick={onClose}
						className="w-full sm:w-auto px-6 bg-root-canvas hover:bg-[#142A2A] border border-root-accent/30 rounded-xl py-2 text-center text-root-text font-black text-[11px] sm:text-xs tracking-widest uppercase transition-all duration-150 cursor-pointer shadow hover:shadow-md"
					>
						{t("detail_negara_ai.common.cancel")}
					</button>

					<button
						onClick={() => { onConfirm(); onClose(); }}
						className="w-full sm:w-auto px-6 bg-amber-600 hover:bg-amber-700 active:bg-amber-800 border border-amber-600 rounded-xl py-2 text-center text-white font-black text-[11px] sm:text-xs tracking-widest uppercase transition-all duration-150 cursor-pointer shadow hover:shadow-md active:scale-[0.98]"
					>
						{t("detail_negara_ai.sanction.confirm")}
					</button>
				</div>

			</div>
		</NotebookModalWrapper>
	);

	if (typeof window !== "undefined") {
		return createPortal(modalContent, document.body);
	}

	return modalContent;
}