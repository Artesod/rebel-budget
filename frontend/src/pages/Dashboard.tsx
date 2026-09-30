import React from 'react';
import PetScreen from '../components/pet/PetScreen';
import { ProgressStrip, RecentLog } from '../components/pet/Strips';
import { usePetData } from '../components/pet/usePetData';

const Dashboard: React.FC = () => {
  const { stats, expenses, isLoading, isError, refetch } = usePetData();

  return (
    <div className="pet-device">
      <h1 className="pet-sr-only">This week's budget</h1>
      <PetScreen stats={stats} isLoading={isLoading} isError={isError} onRetry={() => refetch()} />
      <div className="pet-device__side">
        <ProgressStrip stats={stats} />
        <RecentLog expenses={expenses} isLoading={isLoading} hasBudget={stats.budget !== null} />
      </div>
    </div>
  );
};

export default Dashboard;
