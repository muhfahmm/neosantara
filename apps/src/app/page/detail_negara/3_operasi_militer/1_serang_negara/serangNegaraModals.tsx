"use client";
import { gameStateStorage } from '@/app/logic/gameStateStorage';
import RootInfoModalHeader from '@/app/page/root_modals_design_menu/RootInfoModalHeader';
import React, { useEffect, useRef, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { COUNTRIES_DATA } from "@/app/page/map_system/map-data";
import KonfirmasiPeluncuranSerangan from "./konfirmasi_peluncuran_serangan";
import KonfirmasiSerangModals from "@/app/page/navigasi_menu/2_navigasi_bawah/6_pertahanan/1_serang_negara/modals_menu/KonfirmasiSerangModals";
import { areSameWarCountry, getWarCountryIdentity } from './warCountryIdentity';
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";
import { getLocalizedCountryName } from "@/app/logic/countryNameLogic";

import { getArmadaPowerSummary } from "@/app/page/navigasi_menu/2_navigasi_bawah/6_pertahanan/4_armada/logic/armadaLogic";
import { applyWarLossesToUserArmada } from './war_algoritm/battleEngine';
import { getActivePlayerAttack, type PlayerAttackStatus } from '@/app/page/navigasi_menu/2_navigasi_bawah/6_pertahanan/1_serang_negara/modals_menu/playerAttackStatus';
import { useTravelFuelQuote } from "@/app/page/navigasi_menu/2_navigasi_bawah/3_produksi_konsumsi/fuelLogic/useTravelFuelQuote";
import {
	checkTravelFuel,
	consumeTravelFuel,
	getTravelFuelStatus,
} from "@/app/page/navigasi_menu/2_navigasi_bawah/3_produksi_konsumsi/fuelLogic/travelFuelLogic";

interface SerangNegaraModalProps {
	isOpen: boolean;
	countryName?: string | null;
	selectedCity?: string | null;
	selectedCityId?: string | null;
	playerCountryDetail?: any;
	targetCountryDetail?: any;
	isAttackInProgress?: boolean;
	onClose: () => void;
	onConfirm: (actionType: 'aneksasi' | 'jarah' | 'mundur', targetCountry: string) => void;
	onCloseDetailModal?: () => void;
	onAttackLaunched?: () => void;
	onAttackBlocked?: () => void;
	onPlayerAttackBlocked?: (status: PlayerAttackStatus, requestedTarget: string) => void;
	updatePlayerCountryDetail?: (updater: (prev: any) => any) => void;
}

export default function SerangNegaraModal({
	isOpen,
	countryName,
	selectedCity,
	selectedCityId,
	playerCountryDetail,
	targetCountryDetail,
	isAttackInProgress = false,
	onClose,
	onConfirm,
	onCloseDetailModal,
	onAttackLaunched,
	onAttackBlocked,
	onPlayerAttackBlocked,
	updatePlayerCountryDetail,
}: SerangNegaraModalProps) {
	const { t, language } = useLanguage();
	const [isLaunchConfirmationOpen, setIsLaunchConfirmationOpen] = useState(false);
	const [blockedAttackReason, setBlockedAttackReason] = useState<'pact' | 'self' | null>(null);
	const attackFuelTripIdRef = useRef<string | null>(null);
	const launchedAttackFuelIdsRef = useRef(new Set<string>());
	const playerNameForFuel = String(
		playerCountryDetail?.country ||
		playerCountryDetail?.nama_negara ||
		playerCountryDetail?.name_id ||
		playerCountryDetail?.name_en ||
		"",
	);
	const attackFuelQuote = useTravelFuelQuote(
		playerNameForFuel,
		countryName ?? "",
		"military-attack",
		isOpen && Boolean(countryName),
	);
	const attackFuelStatus = getTravelFuelStatus(
		playerCountryDetail,
		attackFuelQuote.cost,
		attackFuelQuote.loading,
		attackFuelQuote.fallback,
	);

	useEffect(() => {
		if (!isOpen || !countryName) {
			attackFuelTripIdRef.current = null;
			return;
		}
		attackFuelTripIdRef.current = `military-attack-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
		launchedAttackFuelIdsRef.current.clear();
	}, [isOpen, countryName]);

	if (!isOpen || !countryName) return null;

	if (blockedAttackReason) {
		const isSelfAttack = blockedAttackReason === 'self';
		return (
			<div className="fixed inset-0 z-[100] flex items-center justify-center  p-4" role="alertdialog" aria-modal="true" aria-labelledby="attack-block-title">
				<div className="modal-responsive-shell overflow-y-auto rounded-2xl border border-root-accent/30 bg-root-surface text-white shadow-2xl">
					<RootInfoModalHeader
						title={t("detail_negara_ai.military.attackBlockedTitle")}
						titleId="attack-block-title"
						onClose={() => setBlockedAttackReason(null)}
						icon={<ShieldAlert />}
						size="standard"
					/>
					<div className="space-y-5 p-5 sm:p-6">
						<p className="text-sm leading-relaxed text-root-text">
							{isSelfAttack
								? <>{t("detail_negara_ai.military.selfAttackPrefix")} <strong className="text-white">{countryName}</strong> {t("detail_negara_ai.military.selfAttackSuffix")}</>
								: <>{t("detail_negara_ai.military.pactAttackPrefix")} <strong className="text-white">{countryName}</strong> {t("detail_negara_ai.military.pactAttackMid")} <strong className="text-amber-300">{t("detail_negara_ai.actions.nonAggressionPact")}</strong> {t("detail_negara_ai.military.pactAttackSuffix")}</>}
						</p>
						{!isSelfAttack && <p className="text-xs leading-relaxed text-root-subtle">
							{t("detail_negara_ai.military.pactAttackNote")}
						</p>}
						<button type="button" onClick={() => setBlockedAttackReason(null)} className="w-full rounded-xl bg-amber-500 py-3 text-sm font-black uppercase tracking-wider text-root-canvas transition-colors hover:bg-amber-400">
							{t("detail_negara_ai.embassy.understood")}
						</button>
					</div>
				</div>
			</div>
		);
	}

	const targetData = COUNTRIES_DATA.find(
		(c) => c.country.toLowerCase().trim() === countryName.toLowerCase().trim()
	);

	const playerName = playerCountryDetail?.country || 'Afghanistan';
	const localizedPlayerName = getLocalizedCountryName(playerName, language);
	const playerIso = playerCountryDetail?.iso || getWarCountryIdentity(playerName);
	const targetIso = targetData?.iso || getWarCountryIdentity(countryName);
	const isSelfTarget = areSameWarCountry(playerName, countryName, playerIso, targetIso);
	const normalizeCountryName = (name: unknown) => String(name || '')
		.toLowerCase()
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.trim();
	const hasActiveNonAggressionPact = Array.isArray(playerCountryDetail?.nonAggressionPacts) &&
		playerCountryDetail.nonAggressionPacts.some(
			(partner: unknown) => normalizeCountryName(partner) === normalizeCountryName(countryName)
		);

	// Hitung kekuatan militer riil berbasis Armada Power Summary
	const targetSource = targetCountryDetail || targetData || { country: countryName };
	const attackerSummary = getArmadaPowerSummary(playerCountryDetail);
	const targetSummary = getArmadaPowerSummary(targetSource);

	const playerPower = attackerSummary?.totals?.totalPower ?? 1000000;
	const targetPower = targetSummary?.totals?.totalPower ?? 1000000;

	const handleLaunchAttack = (deploymentConfig?: Record<string, number>) => {
		const fuelCost = attackFuelQuote.cost;
		const fuelTripId = attackFuelTripIdRef.current;
		if (
			!fuelTripId ||
			launchedAttackFuelIdsRef.current.has(fuelTripId) ||
			fuelCost === null ||
			!getTravelFuelStatus(
				playerCountryDetail,
				fuelCost,
				attackFuelQuote.loading,
				attackFuelQuote.fallback,
			).ok ||
			!checkTravelFuel(playerCountryDetail, fuelCost).ok
		) return;

		const activeAttack = getActivePlayerAttack();
		if (activeAttack) {
			setIsLaunchConfirmationOpen(false);
			onPlayerAttackBlocked?.(activeAttack, countryName);
			onClose();
			return;
		}
		if (isAttackInProgress) {
			setIsLaunchConfirmationOpen(false);
			onClose();
			onAttackBlocked?.();
			return;
		}
		if (isSelfTarget) {
			setIsLaunchConfirmationOpen(false);
			setBlockedAttackReason('self');
			return;
		}
		if (hasActiveNonAggressionPact) {
			setIsLaunchConfirmationOpen(false);
			setBlockedAttackReason('pact');
			return;
		}

		let committedDeploymentConfig = deploymentConfig;
		if (!committedDeploymentConfig && typeof window !== "undefined") {
			try {
				const saved = gameStateStorage.getItem("deployed_units_config");
				if (saved) {
					committedDeploymentConfig = Object.fromEntries(
						Object.entries(JSON.parse(saved) as Record<string, unknown>).filter(
							(entry): entry is [string, number] => typeof entry[1] === "number",
						),
					);
				}
			} catch (error) {
				console.error("Failed to read the deployment configuration before the attack.", error);
				return;
			}
		}
		if (!committedDeploymentConfig) {
			console.error("attack cancelled because No troops that deployed.");
			return;
		}
		committedDeploymentConfig = Object.fromEntries(
			Object.entries(committedDeploymentConfig)
				.filter((entry): entry is [string, number] => Number.isFinite(entry[1]))
				.map(([key, percentage]) => [key, Math.min(100, Math.max(0, percentage))]),
		);
		if (Object.values(committedDeploymentConfig).every(value => value <= 0)) {
			console.error("attack cancelled because No troops that deployed.");
			return;
		}

		const attackerDetailBeforeDeployment = playerCountryDetail;
		// Hold deployed units out of the available army until battle resolution.
		const { updatedDetail, losses } = applyWarLossesToUserArmada(
			attackerDetailBeforeDeployment,
			1,
			false,
			committedDeploymentConfig,
		);
		if (losses.length === 0) {
			console.error("attack cancelled because troop stock that selected already depleted.");
			return;
		}
		if (!updatePlayerCountryDetail) {
			console.error("attack cancelled because oil stock cannot saved.");
			return;
		}
		const fuelUpdatedDetail = consumeTravelFuel(updatedDetail, fuelCost, {
			id: fuelTripId,
			date: String(
				playerCountryDetail?.currentDate ||
				playerCountryDetail?.gameDate ||
				new Date().toISOString(),
			).slice(0, 10),
			targetCountry: countryName,
			travelType: "military-attack",
			amount: fuelCost,
		});
		if (fuelUpdatedDetail === updatedDetail) return;
		launchedAttackFuelIdsRef.current.add(fuelTripId);
		if (updatePlayerCountryDetail) {
			updatePlayerCountryDetail(() => fuelUpdatedDetail);
		}

		onAttackLaunched?.();
		setIsLaunchConfirmationOpen(false);
		onClose();
		if (onCloseDetailModal) {
			onCloseDetailModal();
		}

		// Trigger animasi perang top-level setelah modal tertutup sepenuhnya
		if (typeof window !== 'undefined') {
			window.dispatchEvent(
				new CustomEvent('start_war_animation', {
					detail: {
						attacker: playerName,
						target: countryName,
						targetCityId: selectedCityId || undefined,
						targetCityName: selectedCity || undefined,
						playerPower,
						targetPower,
						playerCountryDetail: attackerDetailBeforeDeployment,
						targetCountryDetail: targetSource,
						attackerCountryDetail: attackerDetailBeforeDeployment,
						committedArmySnapshot: attackerDetailBeforeDeployment,
						committedArmyDetail: updatedDetail,
						troopsCommitted: true,
						deployedUnitsConfig: committedDeploymentConfig,
					},
				})
			);
		}
	};

	const handleCloseReset = () => {
		setIsLaunchConfirmationOpen(false);
		onClose();
	};

	const handleBackToConfirmation = () => {
		setIsLaunchConfirmationOpen(false);
	};

	if (isLaunchConfirmationOpen) {
		return (
			<KonfirmasiPeluncuranSerangan
				playerName={localizedPlayerName}
				playerIso={String(playerIso).toLowerCase()}
				playerPower={playerPower}
				targetName={countryName}
				targetIso={String(targetIso).toLowerCase()}
				targetPower={targetPower}
				onBack={handleBackToConfirmation}
				onConfirm={handleLaunchAttack}
			/>
		);
	}

	const targetForConfirmation = {
		countryName,
		payload: targetCountryDetail || targetData || { country: countryName },
	};

	return (
		<KonfirmasiSerangModals
			isOpen={isOpen}
			onClose={handleCloseReset}
			targetCountry={targetForConfirmation}
			countryDetail={playerCountryDetail}
			onAttackBlocked={(status, requestedTarget) => onPlayerAttackBlocked?.(status, requestedTarget)}
			travelFuelStatus={attackFuelStatus}
			onConfirm={(deploymentConfig) => {
				if (isSelfTarget) {
					setBlockedAttackReason('self');
					return;
				}
				if (hasActiveNonAggressionPact) {
					setBlockedAttackReason('pact');
					return;
				}
				handleLaunchAttack(deploymentConfig);
			}}
		/>
	);
}