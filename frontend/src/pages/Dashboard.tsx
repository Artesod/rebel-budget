import React from 'react';
import PetScreen from '../components/pet/PetScreen';
import { ProgressStrip, RecentLog } from '../components/pet/Strips';
import { usePetData } from '../components/pet/usePetData';
import { usePetUI } from '../components/pet/PetUIContext';
import ProgressLine from '../components/pet/ProgressLine';

const Dashboard: React.FC = () => {
  const { stats, expenses, isLoading, isError, refetch } = usePetData();
  const { isLogging, isChatOpen, feed } = usePetUI();

  return (
    <div className="pet-device pet-device--home">
      <h1 className="pet-sr-only">This week's budget</h1>
      <PetScreen stats={stats} isLoading={isLoading} isError={isError} onRetry={() => refetch()} />
      {/* phones only (CSS); Log and Talk take its room */}
      {!isLogging && !isChatOpen && <ProgressLine stats={stats} feed={feed} />}
      {/* desktop only: on phones Level lives on Stats and the full log on Expenses */}
      <div className="pet-device__side">
        <ProgressStrip stats={stats} />
        <RecentLog expenses={expenses} isLoading={isLoading} hasBudget={stats.budget !== null} />
      </div>
    </div>
  );
};

export default Dashboard;
